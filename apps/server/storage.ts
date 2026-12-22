import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Project, Run } from '../../packages/protocol/index.ts'

/**
 * The database is private to one ENSAY process. Keeping the exclusive writer
 * lock across commits lets startup safely recover orphaned "running" rows.
 */
export function openStore(dir: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(dir, 'ensay.sqlite'), { allowExtension: false })
  const transaction = <T>(fn: () => T) => {
    db.exec('BEGIN EXCLUSIVE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  function listProjects(): Project[] {
    return db
      .prepare('SELECT body FROM projects ORDER BY rowid DESC')
      .all()
      .map((row) => JSON.parse(String(row.body)) as Project)
  }
  function listRuns(): Run[] {
    return db
      .prepare('SELECT body FROM runs ORDER BY rowid DESC')
      .all()
      .map((row) => JSON.parse(String(row.body)) as Run)
  }
  function putProject(project: Project) {
    db.prepare(
      'INSERT INTO projects(id,body) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',
    ).run(project.id, JSON.stringify(project))
  }
  function saveRun(run: Run) {
    db.prepare(
      'INSERT INTO runs(id,project_id,body) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',
    ).run(run.id, run.projectId, JSON.stringify(run))
  }
  function putShot(id: string, png: Buffer) {
    const digest = createHash('sha256').update(png).digest('hex')
    transaction(() => {
      db.prepare('INSERT OR IGNORE INTO shots(id,png) VALUES(?,?)').run(digest, png)
      db.prepare('INSERT OR IGNORE INTO references_shot(run_id,shot_id) VALUES(?,?)').run(
        id,
        digest,
      )
    })
    return digest
  }
  function getShot(id: string) {
    const data = db.prepare('SELECT png FROM shots WHERE id=?').get(id)?.png
    return data instanceof Uint8Array ? Buffer.from(data) : undefined
  }
  function collect() {
    db.exec(
      'DELETE FROM shots WHERE NOT EXISTS (SELECT 1 FROM references_shot WHERE shot_id=shots.id)',
    )
  }
  function prune(retention: number) {
    db.prepare(
      `DELETE FROM runs WHERE id IN (
      SELECT id FROM (
        SELECT id, ROW_NUMBER() OVER(PARTITION BY project_id ORDER BY rowid DESC) AS rank FROM runs
      ) WHERE rank > ?
    )`,
    ).run(retention)
    collect()
  }
  try {
    db.exec(
      'PRAGMA locking_mode=EXCLUSIVE; PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON',
    )
    transaction(() => {
      const version = db.prepare('PRAGMA user_version').get()?.user_version
      if (version === 0) {
        db.exec(`
          CREATE TABLE projects(id TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT;
          CREATE TABLE runs(
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(id),
            body TEXT NOT NULL
          ) STRICT;
          CREATE INDEX runs_by_project ON runs(project_id);
          CREATE TABLE shots(id TEXT PRIMARY KEY, png BLOB NOT NULL) STRICT;
          CREATE TABLE references_shot(
            run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
            shot_id TEXT NOT NULL REFERENCES shots(id),
            PRIMARY KEY(run_id,shot_id)
          ) STRICT;
          CREATE INDEX shot_owners ON references_shot(shot_id);
          CREATE TABLE settings(retention INTEGER NOT NULL CHECK(retention BETWEEN 5 AND 100)) STRICT;
          INSERT INTO settings VALUES(30);
          PRAGMA user_version=1;
        `)
        putProject({
          id: randomUUID(),
          name: 'Orbit Store',
          fixed: false,
          created: Date.now(),
          scenarios: [],
        })
      } else if (version !== 1 && version !== 2) {
        throw new Error('Unsupported ENSAY data version. Update ENSAY or use a new directory.')
      }
      if (version === 0 || version === 1)
        db.exec(`
        CREATE TABLE authorities(project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE, digest TEXT NOT NULL) STRICT;
        PRAGMA user_version=2;
      `)
      let recovering = false
      for (const run of listRuns()) {
        if (run.status !== 'running') continue
        recovering = true
        // An abrupt stop between a shot commit and its event checkpoint must
        // not leave unattached images accessible via their content digest.
        const keep = new Set(run.events.map((e) => e.shot))
        const images = db.prepare('SELECT shot_id FROM references_shot WHERE run_id=?').all(run.id)
        for (const { shot_id: digest } of images) {
          if (!keep.has(String(digest))) {
            db.prepare('DELETE FROM references_shot WHERE run_id=? AND shot_id=?').run(
              run.id,
              digest,
            )
          }
        }
        run.status = 'inconclusive'
        run.events.push({
          kind: 'system',
          ms: run.duration,
          outcome: 'error',
          message: 'Server interrupted before this run finished.',
        })
        saveRun(run)
      }
      if (recovering) collect()
    })
    return {
      projects: listProjects(),
      runs: listRuns(),
      retention: Number(db.prepare('SELECT retention FROM settings').get()?.retention),
      putProject,
      authorize(project: Project, digest: string) {
        transaction(() => {
          putProject(project)
          db.prepare('INSERT OR REPLACE INTO authorities(project_id,digest) VALUES(?,?)').run(
            project.id,
            digest,
          )
        })
      },
      authority(projectId: string) {
        const digest = db
          .prepare('SELECT digest FROM authorities WHERE project_id=?')
          .get(projectId)?.digest
        return typeof digest === 'string' ? digest : undefined
      },
      storedBytes() {
        return Number(
          db.prepare('SELECT COALESCE(SUM(length(png)),0) AS bytes FROM shots').get()?.bytes,
        )
      },
      saveRun,
      putShot,
      getShot,
      insertRun(run: Run | Run[], retention: number) {
        transaction(() => {
          for (const record of Array.isArray(run) ? run.toReversed() : [run]) saveRun(record)
          prune(retention)
        })
        return listRuns()
      },

      removeProject(id: string) {
        transaction(() => {
          db.prepare('DELETE FROM runs WHERE project_id=?').run(id)
          db.prepare('DELETE FROM projects WHERE id=?').run(id)
          collect()
        })
      },
      removeRun(id: string) {
        transaction(() => {
          db.prepare('DELETE FROM runs WHERE id=?').run(id)
          collect()
        })
      },
      setRetention(retention: number) {
        transaction(() => {
          db.prepare('UPDATE settings SET retention=?').run(retention)
          prune(retention)
        })
        return listRuns()
      },
      close: () => db.close(),
    }
  } catch (err) {
    db.close()
    throw err
  }
}
