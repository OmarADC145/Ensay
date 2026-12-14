// A paired, deterministic regression experiment with an explicit oracle.
// No network destinations or project paths are accepted from the command line.
import { execFile } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises'
import { start } from '../apps/server/index.ts'
import { LabClient } from '../packages/cli/client.ts'
import { verifyProof } from '../packages/evidence/index.ts'
import { checkout } from '../packages/protocol/index.ts'

async function measure(dir: string) {
  const server = await start(0, dir)
  try {
    const port = new URL(server.url).port
    const client = new LabClient(port)
    // Test the public CLI boundary, including release-gate exit codes.
    function cli(expected: number, ...args: string[]): Promise<void> {
      return new Promise((resolve, reject) => {
        const entry = join(import.meta.dirname, '../packages/cli/index.ts')
        execFile(
          process.execPath,
          [entry, ...args],
          {
            env: { ...process.env, ENSAY_PORT: port },
            timeout: 110_000,
          },
          (err, stdout, stderr) => {
            if (err?.signal || (err?.code ?? 0) !== expected)
              return reject(
                new Error(
                  [
                    args[0],
                    'expected exit',
                    expected,
                    'observed',
                    err?.code ?? 0,
                    stderr,
                    stdout,
                  ].join(' '),
                ),
              )
            resolve()
          },
        )
      })
    }

    const before = performance.now()
    const cpu = process.cpuUsage()
    const file = join(dir, 'checkout.proof')
    const scenario = join(dir, 'checkout.json')
    await writeFile(scenario, JSON.stringify(checkout))
    await cli(0, 'create', 'ProofBench')
    const project = (await client.state()).projects[0]
    assert.equal(project.name, 'ProofBench')
    await cli(2, 'run', '--scenario', scenario, '--project', project.id, '--gate')
    const baseline = (await client.state()).runs[0]
    assert.equal(baseline.projectId, project.id)
    await cli(0, 'export', baseline.id, file)
    const proof = verifyProof(await readFile(file))
    assert.equal(proof.manifest.run.id, baseline.id)
    assert(proof.manifest.images.length > 0, 'Expected browser screenshots')
    await cli(0, 'reproduce', file, '--project', project.id)
    const replay = (await client.state()).runs[0]
    await cli(0, 'fix', '--project', project.id)
    await cli(0, 'run', '--project', project.id, '--gate')
    const patched = (await client.state()).runs[0]

    const cases = [baseline, replay, patched].map((run, index) => {
      assert.equal(run.projectId, project.id)
      assert.deepEqual(run.scenario, checkout)
      assert.equal(run.fixed, index === 2)
      assert.equal(run.browser, baseline.browser)
      const finding = run.findings.find(
        (f) => f.id === 'checkout-contract' && f.engine === 'Integrity',
      )
      const order = run.events.find((e) => e.kind === 'network' && e.step === 'submit')
      const confirmation = run.events.find(
        (e) => e.kind === 'check' && e.shot && e.step === 'confirm',
      )
      assert.equal(order?.message, 'POST /api/orders → ' + (index === 2 ? '201' : '422'))
      assert.equal(confirmation?.outcome, index === 2 ? 'ok' : 'error')
      if (finding) {
        assert.equal(run.events[finding.event]?.step, 'submit')
        assert(run.events[finding.event].shot, 'Missing submit screenshot')
      }
      return {
        trial: ['baseline', 'reproduction', 'patch'][index],
        expectedDefect: index < 2,
        observedDefect: !!finding,
        request: order?.message,
        status: run.status,
        elapsedMs: run.duration,
        samples: run.samples.length,
      }
    })
    assert.equal(new Set([baseline.id, replay.id, patched.id]).size, 3)
    const report = {
      fixture: 'Orbit Store checkout',
      oracle: 'Integrity / checkout-contract',
      browser: baseline.browser,
      seed: checkout.seed,
      cases,
      reproduced: cases[0].observedDefect && cases[1].observedDefect,
      falsePositives: cases.filter((c) => !c.expectedDefect && c.observedDefect).length,
      falseNegatives: cases.filter((c) => c.expectedDefect && !c.observedDefect).length,
      screenshots: proof.manifest.images.length,
      serverProcess: {
        cpuMicroseconds: process.cpuUsage(cpu),
        peakRssKiB: process.resourceUsage().maxRSS,
      },
      wallMs: Math.round(performance.now() - before),
    }
    console.log(JSON.stringify(report, null, 2))
    assert.equal(report.falsePositives, 0)
    assert.equal(report.falseNegatives, 0)
    assert.deepEqual(
      cases.map((c) => c.status),
      ['failed', 'failed', 'passed'],
    )
  } finally {
    await server.close()
  }
}

const dir = await mkdtemp(join(tmpdir(), 'ensay-bench-'))
try {
  await measure(dir)
} finally {
  await rm(dir, { recursive: true, force: true })
}
