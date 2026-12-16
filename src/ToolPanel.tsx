import type { Tool } from './tools'

type Props = {
  tool: Tool
  en: boolean
  deployed: boolean
  waiting: boolean
  change: (next: Tool | null, apply?: boolean) => void
}

export function ToolPanel({ tool, en, deployed, waiting, change }: Props) {
  const balance = tool.kind === 'balance'
  const title = balance ? (en ? 'Fulcrum' : '平衡支点') : (en ? 'Tilt board' : '倾斜菜板')
  const range = balance ? 75 : 16
  const adjustment = balance ? (en ? 'Position' : '位置') : (en ? 'Slope' : '倾角')
  const direction = en ? 'Direction' : '方向'
  return (
    <section className="tool-panel" aria-label={title}>
      <header>
        <strong>{title}</strong>
        <span role="status">
          {waiting ? (en ? 'Wait for it to settle' : '等食材放稳后再试')
            : !deployed ? (en ? 'Adjust before use' : '先调节，再启用')
            : balance ? (en ? 'Drag the fruit to balance' : '拖动食材，观察平衡')
            : (en ? 'Watch which way it rolls' : '观察食材滚动方向')}
        </span>
      </header>
      <div className="adjustments">
        <label>
          {adjustment}
          <input type="range" aria-label={adjustment} min={-range} max={range} value={tool.value}
            onChange={(e) => change({ ...tool, value: e.currentTarget.valueAsNumber })} />
          <b>{balance ? tool.value + ' mm' : tool.value + '°'}</b>
        </label>
        <label>
          {direction}
          <input type="range" aria-label={direction} min="-90" max="90" value={tool.angle}
            onChange={(e) => change({ ...tool, angle: e.currentTarget.valueAsNumber })} />
          <b>{tool.angle}°</b>
        </label>
      </div>
      <div className="choices">
        {!deployed && <button onClick={() => change(null)}>{en ? 'Cancel' : '取消'}</button>}
        {/* Keep a Space press after Apply from activating a newly focused Retract action. */}
        <button
          key={deployed ? 'retract' : 'apply'}
          className="active"
          disabled={!balance && !deployed && !tool.value}
          onClick={() => change(deployed ? null : tool, true)}
        >
          {deployed ? (en ? 'Retract' : '撤回工具') : (en ? 'Apply' : '启用工具')}
        </button>
      </div>
    </section>
  )
}
