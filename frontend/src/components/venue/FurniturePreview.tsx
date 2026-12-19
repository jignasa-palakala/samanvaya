import type { FurnitureDefinition } from '../../data/furniture'

export function FurniturePreview({ item }: { item: FurnitureDefinition }) {
  const round = item.type.startsWith('round_table')
  const rect = item.type.startsWith('rect_table') || item.type === 'banquet_table'
  const chair = item.type.includes('chair')
  const stage = item.type.includes('stage') && item.type !== 'stage_chair'
  const sofa = item.type.includes('sofa') || item.type.includes('loveseat')
  const lounge = item.type.includes('sofa') || item.type.includes('armchair')
  const service = ['buffet', 'beverage', 'dessert'].includes(item.type)
  const plant = item.type === 'planter'
  const arch = item.type === 'arch'
  const mandap = item.type === 'mandap'
  const dance = item.type === 'dance_floor'

  return (
    <svg viewBox="0 0 92 68" role="img" aria-label={`${item.name} top-down preview`} className="furniture-preview-svg">
      <ellipse cx="46" cy="57" rx="31" ry="5" fill="#44362F" opacity=".08" />
      {round && (
        <>
          <circle cx="46" cy="34" r="22" fill={item.fill} stroke={item.accent} strokeWidth="2" />
          <circle cx="46" cy="34" r="7" fill="#E9D5D0" stroke="#A79583" />
          {[0,60,120,180,240,300].map((angle) => {
            const rad = angle * Math.PI / 180
            return <g key={angle}><rect x={41 + Math.cos(rad) * 29} y={29 + Math.sin(rad) * 29} width="10" height="12" rx="4" fill="#F4EDE0" stroke="#BDA675" /><rect x={43 + Math.cos(rad) * 29} y={38 + Math.sin(rad) * 29} width="6" height="3" rx="1.5" fill="#C6A46A" /></g>
          })}
        </>
      )}
      {chair && (
        <>
          <rect x="31" y="19" width="30" height="30" rx="8" fill={item.fill} stroke={item.accent} strokeWidth="2" />
          <path d="M34 20v-7c0-3 3-5 6-5h12c3 0 6 2 6 5v7" fill="none" stroke={item.accent} strokeWidth="3" />
          <path d="M31 35h30M46 21v27" stroke={item.accent} strokeWidth="1" opacity=".6" />
        </>
      )}
      {rect && (
        <>
          <rect x="10" y="22" width="72" height="26" rx="5" fill={item.fill} stroke={item.accent} strokeWidth="2" />
          {[16,38,60,82].map((x) => (
            <g key={x}>
              <rect x={x - 5} y="11" width="10" height="9" rx="3" fill="#F4EDE0" stroke={item.accent} />
              <rect x={x - 5} y="50" width="10" height="9" rx="3" fill="#F4EDE0" stroke={item.accent} />
            </g>
          ))}
        </>
      )}
      {item.type.includes('table') && !round && !rect && (
        <>
          <ellipse cx="46" cy="35" rx={item.type === 'gold_table' ? 20 : 28} ry="17" fill={item.fill} stroke={item.accent} strokeWidth="2" />
          <ellipse cx="46" cy="39" rx="5" ry="3" fill={item.accent} />
          {[27,65].map((x) => <line key={x} x1={x} y1="49" x2={x - 3} y2="58" stroke={item.accent} strokeWidth="2" />)}
        </>
      )}
      {['ottoman', 'floral', 'flower_arrangement', 'candle', 'candelabra', 'pedestal'].includes(item.type) && (
        <>
          {item.type === 'floral' || item.type === 'flower_arrangement' ? (
            <>
              <circle cx="46" cy="40" r="15" fill={item.fill} stroke={item.accent} strokeWidth="2" />
              {[0,72,144,216,288].map((angle) => {
                const rad = angle * Math.PI / 180
                return <circle key={angle} cx={46 + Math.cos(rad) * 12} cy={38 + Math.sin(rad) * 12} r="6" fill={angle % 144 ? '#E9D5D0' : '#FFFDF8'} stroke={item.accent} />
              })}
            </>
          ) : item.type === 'ottoman' ? (
            <rect x="25" y="22" width="42" height="32" rx="12" fill={item.fill} stroke={item.accent} strokeWidth="2" />
          ) : (
            <>
              <rect x="37" y="31" width="18" height="22" rx="4" fill={item.fill} stroke={item.accent} strokeWidth="2" />
              <rect x="31" y="50" width="30" height="5" rx="2.5" fill={item.accent} />
              {item.type !== 'pedestal' && [39,46,53].map((x) => <g key={x}><line x1={46} y1="31" x2={x} y2="18" stroke={item.accent} strokeWidth="2" /><circle cx={x} cy="17" r="2.5" fill="#FFF4BE" stroke={item.accent} /></g>)}
            </>
          )}
        </>
      )}
      {(stage || mandap) && (
        <>
          <rect x="12" y="20" width="68" height="38" rx="5" fill={item.fill} stroke={item.accent} strokeWidth="2" />
          <rect x="17" y="25" width="58" height="28" rx="3" fill="none" stroke={item.accent} strokeWidth="1" strokeDasharray="4 3" />
          {mandap && [21,71].map((x) => <rect key={x} x={x} y="11" width="5" height="43" rx="2" fill="#C6A46A" />)}
        </>
      )}
      {sofa && (
        <>
          <rect x="10" y="20" width="72" height="35" rx="12" fill={item.fill} stroke={item.accent} strokeWidth="2" />
          <rect x="16" y="25" width="60" height="18" rx="8" fill="none" stroke={item.accent} strokeWidth="1.5" />
          {[20,46,72].map((x) => <circle key={x} cx={x} cy="44" r="3" fill={item.accent} />)}
        </>
      )}
      {lounge && !sofa && (
        <>
          <rect x="24" y="15" width="44" height="43" rx="18" fill={item.fill} stroke={item.accent} strokeWidth="2" />
          <rect x="31" y="22" width="30" height="28" rx="12" fill="none" stroke={item.accent} strokeWidth="1.5" />
        </>
      )}
      {service && (
        <>
          <rect x="8" y="20" width="76" height="36" rx="5" fill={item.fill} stroke={item.accent} strokeWidth="2" />
          <rect x="14" y="26" width="64" height="8" rx="4" fill="#FFFDF8" stroke={item.accent} />
          {[22,38,54,70].map((x) => <circle key={x} cx={x} cy="45" r="4" fill={item.accent} />)}
        </>
      )}
      {plant && (
        <>
          <circle cx="46" cy="38" r="19" fill="#A7AD98" stroke="#64705D" strokeWidth="2" />
          {[0,72,144,216,288].map((angle) => {
            const rad = angle * Math.PI / 180
            return <ellipse key={angle} cx={46 + Math.cos(rad) * 12} cy={38 + Math.sin(rad) * 12} rx="7" ry="11" fill="#BEC4AC" stroke="#64705D" transform={`rotate(${angle} ${46 + Math.cos(rad) * 12} ${38 + Math.sin(rad) * 12})`} />
          })}
        </>
      )}
      {arch && (
        <>
          <path d="M15 51V31C15 14 31 8 46 8s31 6 31 23v20" fill="none" stroke={item.accent} strokeWidth="6" />
          {[20,29,38,54,63,72].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 18 : 14} r="5" fill={i % 2 ? '#E9D5D0' : '#A7AD98'} />)}
        </>
      )}
      {dance && (
        <>
          <rect x="9" y="13" width="74" height="44" rx="4" fill={item.fill} stroke={item.accent} strokeWidth="2" />
          <path d="M15 51 77 19M15 34l31-16M46 51l31-16" stroke={item.accent} strokeWidth="1" strokeDasharray="5 4" />
        </>
      )}
    </svg>
  )
}
