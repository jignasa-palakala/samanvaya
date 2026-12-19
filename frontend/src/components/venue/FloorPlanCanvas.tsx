import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import Konva from 'konva'
import { Circle, Group, Layer, Line, Rect, Stage, Text, Transformer } from 'react-konva'
import type { VenueObject } from '../../types/venue'
import { canvasToWorld, pixelsPerWorldUnit, worldToCanvas } from '../../utils/worldCoordinates'

interface Props {
  objects: VenueObject[]
  selectedId: string | null
  venueWidth: number
  venueHeight: number
  zoom: number
  snapToGrid: boolean
  onSelect: (id: string | null) => void
  onChange: (object: VenueObject) => void
  onDrop: (x: number, y: number) => void
  panMode: boolean
  unit: 'feet' | 'metres'
}

export interface FloorPlanCanvasHandle {
  toDataURL: () => string
  fit: () => void
}

function CanvasObject({ item, selected, snapToGrid, venueWidth, venueHeight, unit, onSelect, onChange }: {
  item: VenueObject
  selected: boolean
  snapToGrid: boolean
  venueWidth: number
  venueHeight: number
  unit: 'feet' | 'metres'
  onSelect: () => void
  onChange: (object: VenueObject) => void
}) {
  const shapeRef = useRef<Konva.Group>(null)
  const transformerRef = useRef<Konva.Transformer>(null)

  useEffect(() => {
    if (selected && transformerRef.current && shapeRef.current) {
      transformerRef.current.nodes([shapeRef.current])
      transformerRef.current.getLayer()?.batchDraw()
    }
  }, [selected])

  const snap = (value: number) => snapToGrid ? Math.round(value / 20) * 20 : value
  const isRound = item.type.startsWith('round_table')
  const isRectTable = item.type.startsWith('rect_table') || item.type === 'banquet_table'
  const isChair = item.type.includes('chair')
  const isMandap = item.type === 'mandap'
  const isSofa = item.type.includes('sofa') || item.type.includes('loveseat')
  const isStageChair = item.type.includes('stage_chair') || item.type.includes('chiavari') || item.type.includes('armchair')
  const isService = ['buffet', 'beverage', 'dessert'].includes(item.type)
  const isPlanter = item.type === 'planter'
  const isArch = item.type === 'arch'
  const scale = pixelsPerWorldUnit(unit)
  const widthPx = item.width * scale
  const heightPx = item.height * scale
  const xPx = worldToCanvas(item.x, unit)
  const yPx = worldToCanvas(item.y, unit)

  return (
    <>
      <Group
        ref={shapeRef}
        x={xPx}
        y={yPx}
        width={widthPx}
        height={heightPx}
        rotation={item.rotation}
        draggable={!item.locked}
        onClick={(event) => { event.cancelBubble = true; onSelect() }}
        onTap={onSelect}
        onDragEnd={(event) => {
          const rawXPx = snap(event.target.x())
          const rawYPx = snap(event.target.y())
          const rawX = canvasToWorld(rawXPx, unit)
          const rawY = canvasToWorld(rawYPx, unit)
          onChange({
            ...item,
            x: Math.max(0, Math.min(rawX, canvasToWorld(venueWidth, unit) - item.width)),
            y: Math.max(0, Math.min(rawY, canvasToWorld(venueHeight, unit) - item.height)),
          })
        }}
        onTransformEnd={() => {
          const node = shapeRef.current
          if (!node) return
          const scaleX = node.scaleX()
          const scaleY = node.scaleY()
          node.scaleX(1)
          node.scaleY(1)
          const nextWidth = Math.max(0.25, item.width * scaleX)
          const nextHeight = Math.max(0.25, item.height * scaleY)
          onChange({
            ...item,
            x: Math.max(0, Math.min(canvasToWorld(snap(node.x()), unit), canvasToWorld(venueWidth, unit) - nextWidth)),
            y: Math.max(0, Math.min(canvasToWorld(snap(node.y()), unit), canvasToWorld(venueHeight, unit) - nextHeight)),
            rotation: Math.round(node.rotation()),
            width: nextWidth,
            height: nextHeight,
          })
        }}
      >
        {isRound ? (
          <>
            <Circle x={widthPx / 2} y={heightPx / 2} radius={widthPx / 2} fill={item.fill} stroke={item.accent} strokeWidth={3} />
            {Array.from({ length: item.chairArrangement === 'none' ? 0 : Math.min(item.chairCount ?? 10, 16) }).map((_, index) => {
              const chairCount = Math.min(item.chairCount ?? 10, 16)
              const angle = (index / chairCount) * Math.PI * 2
              const chairRadius = 0.275 * scale
              const orbitRadius = Math.max(1, Math.min(widthPx, heightPx) / 2) + chairRadius + 0.05 * scale
              return <Circle
                key={index}
                x={widthPx / 2 + Math.cos(angle) * orbitRadius}
                y={heightPx / 2 + Math.sin(angle) * orbitRadius}
                radius={chairRadius}
                fill="#F3EBDD"
                stroke="#BDA675"
                strokeWidth={1.5}
              />
            })}
          </>
        ) : (
          <>
            <Rect
              width={widthPx}
              height={heightPx}
              cornerRadius={isMandap ? 12 : item.type === 'pillar' ? 6 : 14}
              fill={item.fill}
              stroke={item.accent}
              strokeWidth={2}
              shadowColor="rgba(68,54,47,0.12)"
              shadowBlur={8}
              shadowOffsetY={3}
            />
            {isRectTable && (
              <>
                {Array.from({ length: item.chairArrangement === 'none' ? 0 : Math.min(item.chairCount ?? 8, 16) }).map((_, index) => {
                  const count = Math.min(item.chairCount ?? 8, 16)
                  const paired = item.chairArrangement === 'paired'
                  const chairRadius = 0.275 * scale
                  const chairGap = 0.05 * scale
                  let x = 0
                  let y = 0
                  if (paired) {
                    const sideCount = Math.ceil(count / 2)
                    const side = index < sideCount ? 0 : 1
                    const sideIndex = index < sideCount ? index : index - sideCount
                    const inset = chairRadius + chairGap
                    x = sideCount === 1 ? widthPx / 2 : inset + (sideIndex * (widthPx - 2 * inset) / Math.max(1, sideCount - 1))
                    y = side === 0 ? -chairRadius - chairGap : heightPx + chairRadius + chairGap
                  } else {
                    const side = index % 4
                    const sideIndex = Math.floor(index / 4)
                    const sideCount = Math.ceil((count - side) / 4)
                    const fraction = (sideIndex + 1) / (sideCount + 1)
                    if (side === 0) {
                      x = widthPx * fraction
                      y = -chairRadius - chairGap
                    } else if (side === 1) {
                      x = widthPx + chairRadius + chairGap
                      y = heightPx * fraction
                    } else if (side === 2) {
                      x = widthPx * (1 - fraction)
                      y = heightPx + chairRadius + chairGap
                    } else {
                      x = -chairRadius - chairGap
                      y = heightPx * (1 - fraction)
                    }
                  }
                  return <Circle key={index} x={x} y={y} radius={chairRadius} fill="#F3EBDD" stroke={item.accent} strokeWidth={1.2} />
                })}
              </>
            )}
            {isSofa && (
              <>
                <Rect x={8} y={8} width={widthPx - 16} height={heightPx * 0.42} cornerRadius={heightPx * 0.2} fill="#FFFCF5" stroke={item.accent} strokeWidth={1.5} />
                {Array.from({ length: 3 }).map((_, index) => (
                  <Line key={index} points={[widthPx * (0.24 + index * 0.26), 12, widthPx * (0.24 + index * 0.26), heightPx - 10]} stroke={item.accent} strokeWidth={0.8} />
                ))}
              </>
            )}
            {isStageChair && (
              <>
                <Rect x={5} y={5} width={widthPx - 10} height={heightPx - 10} cornerRadius={8} fill="#FFFCF5" stroke={item.accent} strokeWidth={1.5} />
                <Line points={[10, heightPx - 8, widthPx - 10, heightPx - 8]} stroke={item.accent} strokeWidth={2} />
                <Line points={[widthPx / 2, 8, widthPx / 2, heightPx - 8]} stroke={item.accent} strokeWidth={1} />
              </>
            )}
            {isService && (
              <>
                <Rect x={8} y={8} width={widthPx - 16} height={18} cornerRadius={8} fill="#FFFDF8" stroke={item.accent} strokeWidth={1} />
                {Array.from({ length: 4 }).map((_, index) => (
                  <Circle key={index} x={25 + index * ((widthPx - 50) / 3)} y={heightPx - 16} radius={7} fill={item.accent} opacity={0.75} />
                ))}
              </>
            )}
            {isPlanter && (
              <>
                {Array.from({ length: 6 }).map((_, index) => {
                  const angle = (index / 6) * Math.PI * 2
                  return <Circle key={index} x={widthPx / 2 + Math.cos(angle) * 12} y={heightPx / 2 + Math.sin(angle) * 12} radius={9} fill="#BEC4AC" stroke="#64705D" strokeWidth={1} />
                })}
              </>
            )}
            {isArch && (
              <>
                <Line points={[12, heightPx - 8, 12, 18, 24, 8, widthPx - 24, 8, widthPx - 12, 18, widthPx - 12, heightPx - 8]} stroke={item.accent} strokeWidth={6} />
                {Array.from({ length: 7 }).map((_, index) => <Circle key={index} x={18 + index * ((widthPx - 36) / 6)} y={index % 2 ? 13 : 19} radius={5} fill={index % 2 ? '#E9D5D0' : '#A7AD98'} />)}
              </>
            )}
          </>
        )}
        {item.type === 'dance_floor' && (
          <Line
            points={[12, heightPx - 12, widthPx - 12, 12]}
            stroke="rgba(198,164,106,0.55)"
            strokeWidth={2}
            dash={[8, 7]}
          />
        )}
        {item.type === 'stage_platform' && (
          <Rect x={12} y={12} width={widthPx - 24} height={heightPx - 24} stroke="rgba(198,164,106,0.6)" strokeWidth={2} />
        )}
        {isChair && (
          <Rect x={5} y={5} width={widthPx - 10} height={heightPx - 10} cornerRadius={8} stroke={item.accent} strokeWidth={1} />
        )}
        {item.label && (
          <Text
            text={item.label}
            x={0}
            y={heightPx / 2 - 8}
            width={widthPx}
            align="center"
            fontSize={12}
            fontStyle="bold"
            fill="#44362F"
          />
        )}
      </Group>
      {selected && (
        <Transformer
          ref={transformerRef}
          enabledAnchors={item.locked ? [] : ['top-left', 'top-right', 'bottom-left', 'bottom-right']}
          rotateEnabled={!item.locked}
          borderStroke="#A88643"
          anchorStroke="#A88643"
          anchorFill="#FFFDF8"
          anchorSize={8}
          borderDash={[4, 3]}
        />
      )}
    </>
  )
}

export const FloorPlanCanvas = forwardRef<FloorPlanCanvasHandle, Props>(function FloorPlanCanvas(props, ref) {
  const stageRef = useRef<Konva.Stage>(null)
  useImperativeHandle(ref, () => ({
    toDataURL: () => stageRef.current?.toDataURL({ pixelRatio: 2 }) ?? '',
    fit: () => {
      const stage = stageRef.current
      stage?.scale({ x: props.zoom, y: props.zoom })
      stage?.position({ x: 0, y: 0 })
      stage?.batchDraw()
    },
  }))

  const grid = 20
  return (
    <div
      className="venue-stage-wrap"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        event.stopPropagation()
        const stage = stageRef.current
        stage?.setPointersPositions(event.nativeEvent)
        const point = stage?.getRelativePointerPosition()
        if (point) props.onDrop(point.x, point.y)
      }}
    >
      <Stage
        ref={stageRef}
        width={props.venueWidth * props.zoom}
        height={props.venueHeight * props.zoom}
        scaleX={props.zoom}
        scaleY={props.zoom}
        draggable={props.panMode}
        onMouseDown={(event) => {
          if (event.target === event.target.getStage()) props.onSelect(null)
        }}
      >
        <Layer>
        <Rect x={0} y={0} width={props.venueWidth} height={props.venueHeight} fill="#FFFEFA" stroke="#44362F" strokeWidth={2} />
        {Array.from({ length: Math.floor(props.venueWidth / grid) + 1 }).map((_, index) => (
          <Line key={`v${index}`} points={[index * grid, 0, index * grid, props.venueHeight]} stroke="#E9E4DC" strokeWidth={1} />
        ))}
        {Array.from({ length: Math.floor(props.venueHeight / grid) + 1 }).map((_, index) => (
          <Line key={`h${index}`} points={[0, index * grid, props.venueWidth, index * grid]} stroke="#E9E4DC" strokeWidth={1} />
        ))}
        {props.objects.map((item) => (
          <CanvasObject
            key={item.id}
            item={item}
            selected={item.id === props.selectedId}
            snapToGrid={props.snapToGrid}
            venueWidth={props.venueWidth}
            venueHeight={props.venueHeight}
            unit={props.unit}
            onSelect={() => props.onSelect(item.id)}
            onChange={props.onChange}
          />
        ))}
        </Layer>
      </Stage>
    </div>
  )
})
