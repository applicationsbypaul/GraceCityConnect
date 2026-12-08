import { AccountMenu } from './AccountMenu'
import { memberAccounts } from './storage'

export function Brand({ large = false }: { large?: boolean }) {
  return (
    <header className={'brand ' + (large ? 'brand-large' : '')}>
      <a href="#" aria-label="Grace City Connect home">
        <img src={import.meta.env.BASE_URL + 'logo.png'} alt="" width="124" height="124" />
        <div>
          <div className="wordmark">
            Grace City <span>Connect</span>
          </div>
          <div className="tagline">Restoring Lives and Rebuilding Communities</div>
        </div>
      </a>
      {memberAccounts && <AccountMenu />}
    </header>
  )
}
export function People({ household = false }: { household?: boolean }) {
  const positions = household
    ? [
        [18, 15],
        [82, 15],
        [32, 27],
        [68, 27],
        [50, 30],
      ]
    : [[50, 26]]
  return (
    <svg
      width={household ? 100 : 70}
      height="65"
      viewBox={household ? '0 0 100 68' : '16 0 68 68'}
      aria-hidden="true"
      className="people"
    >
      {positions.map(([x, y], i) => (
        <g
          key={x}
          opacity={household && i < 2 ? 0.75 : 1}
          transform={`translate(${x} ${y}) scale(${household && i < 4 ? 0.73 : 1})`}
        >
          <circle r="12" />
          <path
            d="M-23 38v-7a23 18 0 0 1 46 0v7z"
            stroke="white"
            strokeWidth={household ? 2.5 : 0}
          />
        </g>
      ))}
    </svg>
  )
}
