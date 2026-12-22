import { Network } from 'lucide-react'
import {
  type Agent,
  agents,
  type Pace,
  profiles,
  type Swarm,
  describe,
  nextStep,
} from '../../packages/protocol/swarm.ts'
import { Explain } from './Intelligence.tsx'

const colors = { mobile: '#c0ff62', keyboard: '#ac9bff', reader: '#5fe8ed' }
const pixels = {
  mobile: [
    '   ##   ##   ',
    '    #   #    ',
    '   #######   ',
    '  #########  ',
    ' ###  #  ### ',
    ' ########### ',
    ' # ####### # ',
    ' # #     # # ',
    '   ##   ##   ',
  ],
  keyboard: [
    '      #      ',
    '     ###     ',
    '  #########  ',
    ' ####   #### ',
    ' ## #   # ## ',
    ' ########### ',
    '  ##  #  ##  ',
    '   #######   ',
    '  ##     ##  ',
  ],
  reader: [
    '  ##     ##  ',
    '   ##   ##   ',
    '  #########  ',
    ' ###  #  ### ',
    '#############',
    '# ######### #',
    '# #       # #',
    '   ##   ##   ',
    ' ##       ## ',
  ],
}
function Sprite({
  agent,
  x = 0,
  y = 0,
  width = 36,
}: {
  agent: Agent
  x?: number
  y?: number
  width?: number
}) {
  return (
    <svg
      aria-hidden="true"
      x={x}
      y={y}
      viewBox="0 0 13 9"
      width={width}
      height={(width * 9) / 13}
      fill={colors[agent]}
    >
      <path
        d={pixels[agent]
          .map((line, row) =>
            Array.from(line, (v, i) => (v === '#' ? 'M' + i + ' ' + row + 'h1v1h-1Z' : '')).join(
              '',
            ),
          )
          .join('')}
      />
    </svg>
  )
}
export function Fleet() {
  return (
    <svg className="fleet" aria-hidden="true" viewBox="0 0 460 204" fill="none">
      <defs>
        <pattern id="iso" width="52" height="26" patternUnits="userSpaceOnUse">
          <path d="M0 0 52 26M0 26 52 0" stroke="#aabeef" strokeOpacity=".14" strokeWidth=".65" />
        </pattern>
        <linearGradient id="wafer" x2="1" y2="1">
          <stop stopColor="#323d3e" />
          <stop offset="1" stopColor="#131821" />
        </linearGradient>
        <radialGradient id="flux">
          <stop stopColor="#b9ff54" stopOpacity=".23" />
          <stop offset="1" stopColor="#b9ff54" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="460" height="204" fill="url(#iso)" />
      <ellipse cx="234" cy="110" rx="172" ry="96" fill="url(#flux)" />
      {agents.map((a, i) => {
        const [x, y, d] = (
          [
            [86, 85, 'M86 85v38l82 41 66-33'],
            [234, 56, 'M234 56v18'],
            [382, 85, 'M382 85v38l-82 41-66-33'],
          ] as const
        )[i]
        return (
          <g key={a}>
            <path d={d} stroke={colors[a]} strokeWidth="1.4" strokeDasharray="3 5" />
            <g transform={'translate(' + x + ' ' + y + ')'} stroke={colors[a]}>
              <path d="M-36 3 0 21 36 3v-4L0 16-36-1Z" fill="#141b1b" opacity=".65" />
              <path d="M-36-1 0 17 36-1 0-19Z" fill="#171d20" />
              <g className={'float sprite-' + i} stroke="none">
                <Sprite agent={a} x={-23} y={-43} width={46} />
              </g>
            </g>
          </g>
        )
      })}
      <g transform="translate(234 125)">
        {[29, 14, 0].map((y, i) => (
          <g
            key={i}
            transform={'translate(0 ' + y + ')'}
            stroke={i === 2 ? '#c5ff75' : '#89af58'}
            strokeLinejoin="round"
          >
            <path d="M-85-6 0 36 85-6V1L0 44-85 1Z" fill={i === 1 ? '#b8ff45' : '#222d24'} />
            <path d="M-85-6 0-49 85-6 0 36Z" fill="url(#wafer)" />
            <path d="M-72-6 0-42 72-6 0 30Z" strokeOpacity=".4" />
          </g>
        ))}
        <g transform="matrix(1 .5 -1 .5 0 -6)" fill="#bcff55">
          <path d="M-27-23H24L15-11H-36ZM-22-6H19L10 6H-31ZM-17 11H14L5 23H-26Z" />
        </g>
      </g>
    </svg>
  )
}

export function Team({
  pace,
  setPace,
  live,
  pending,
  report,
}: {
  pace: Pace
  setPace?: (v: Pace) => void
  live?: Swarm
  pending: boolean
  report?: string
}) {
  const length = Math.max(1, ...(live?.agents.map((a) => a.endMs ?? a.startMs) ?? []))
  return (
    <section className="team" aria-label="Agent swarm">
      <div className="row between wrap">
        <h3 className="row">
          <Network size={17} /> Agent swarm
        </h3>
        {setPace && (
          <select
            aria-label="Agent scheduling"
            value={pace}
            disabled={pending}
            onChange={(e) => setPace(e.target.value as Pace)}
          >
            <option value="auto">Auto · up to 3 at once</option>
            <option value="eco">Low power · 1 at a time</option>
            <option value="off">Off · page only</option>
          </select>
        )}
      </div>
      <p>
        {pace === 'off'
          ? 'Only the standard inspection will run.'
          : live
            ? 'Recorded on one static copy · ' +
              live.peak +
              ' concurrent at peak · Times relative to swarm start.'
            : 'Three rule-based visitors share one offline copy. No extra site traffic or model download.'}
      </p>
      {pace !== 'off' && (
        <div className="crew">
          {agents.map((agent) => {
            const trace = live?.agents.find((a) => a.agent === agent)
            const spec = profiles[agent]
            return (
              <div className={'member ' + agent} key={agent}>
                <div className="row">
                  <div className="avatar">
                    <Sprite agent={agent} />
                  </div>
                  <div>
                    <strong>{spec.name}</strong>
                    <small>
                      {spec.role} · {spec.width} px
                    </small>
                  </div>
                </div>
                {!trace ? (
                  <p>
                    {spec.goal}
                    {pending ? ' · Queued' : ''}
                  </p>
                ) : (
                  <>
                    <div className="row between wrap">
                      <strong className={'verdict ' + trace.state}>
                        {trace.state === 'review'
                          ? 'Review'
                          : trace.state === 'clear'
                            ? 'Clear in sample'
                            : trace.state === 'running'
                              ? 'Running'
                              : 'Inconclusive'}
                      </strong>
                      {trace.endMs !== undefined && <code>{trace.endMs - trace.startMs} ms</code>}
                    </div>
                    {trace.endMs !== undefined && (
                      <div className="duration" title={trace.startMs + '–' + trace.endMs + ' ms'}>
                        <div
                          style={{
                            marginLeft: (100 * trace.startMs) / length + '%',
                            width: (100 * (trace.endMs - trace.startMs)) / length + '%',
                            background: colors[agent],
                          }}
                        />
                      </div>
                    )}
                    {trace.checks.map((c) => (
                      <div key={c.test} className="observation">
                        {c.value > 0 ? (
                          <details>
                            <summary>{describe(c)}</summary>
                            <p>{nextStep[c.test]}</p>
                            {report && live && (
                              <Explain
                                target={{
                                  kind: 'page',
                                  report,
                                  group: 'swarm',
                                  index: live.agents.flatMap((a) => a.checks).indexOf(c),
                                }}
                              />
                            )}
                          </details>
                        ) : (
                          describe(c)
                        )}
                      </div>
                    ))}
                  </>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
