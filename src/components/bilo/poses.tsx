import type { ReactNode } from 'react'
import {
  AlertBadge,
  Arm,
  Bell,
  BigEye,
  type BiloExpression,
  Clipboard,
  Confetti,
  GroundShadow,
  HandAt,
  Head,
  Lightbulb,
  MagnifyingGlass,
  Mug,
  QuestionBubble,
  Shield,
  SittingLegs,
  Sparkles,
  StandingLegs,
  Star,
  SweatDrop,
  Torso,
  WifiOffSign,
  Zzz,
} from './parts'

/** Every pose in the registry (BRD-01 "Pose registry"). Add a pose here and in `poseDefinitions`. */
export const biloPoses = [
  'welcome',
  'happy',
  'notification',
  'empty',
  'error',
  'loading',
  'thinking',
  'tip',
  'offline',
  'security',
  'search',
  'mark',
] as const

export type BiloPose = (typeof biloPoses)[number]

interface PoseDefinition {
  /** The drawing's canvas. Full-body poses share 240 × 240, so BILO is the same size in each. */
  viewBox: string
  render: () => ReactNode
}

const FULL_BODY = '0 0 240 240'

/** The shoulders, in the standing frame. */
const LEFT = { x: 88, y: 147, side: -1 } as const
const RIGHT = { x: 152, y: 147, side: 1 } as const

interface FigureProps {
  expression: BiloExpression
  sitting?: boolean
  /** Head tilt in degrees. */
  tilt?: number
  blink?: boolean
  /** A gentle up-and-down bob (loading only). */
  bob?: boolean
  /** Behind everything, in canvas coordinates. */
  behind?: ReactNode
  /** Behind the body (arms by the side), in BILO's frame. */
  back?: ReactNode
  /** In front of the body, behind the head. */
  front?: ReactNode
  /** In front of the head (a hand on the chin). */
  over?: ReactNode
  /** In front of everything, in canvas coordinates. */
  props?: ReactNode
}

/** Composes the shared parts in their drawing order. Sitting lowers the body onto the ground. */
function Figure({
  expression,
  sitting = false,
  tilt,
  blink,
  bob,
  behind,
  back,
  front,
  over,
  props,
}: FigureProps) {
  return (
    <>
      {sitting ? <GroundShadow cy={235} rx={66} /> : <GroundShadow />}
      {behind}
      <g className={bob ? 'motion-safe:animate-bilo-bob' : undefined}>
        <g transform={sitting ? 'translate(0 16)' : undefined}>
          {back}
          {!sitting && <StandingLegs />}
          <Torso />
          {sitting && <SittingLegs />}
          {front}
          <Head expression={expression} tilt={tilt} blink={blink} />
          {over}
        </g>
        {props}
      </g>
    </>
  )
}

/** An arm hanging by the side. */
function RestingArm({ side, angle = 14 }: { side: -1 | 1; angle?: number }) {
  const shoulder = side === -1 ? LEFT : RIGHT
  return <Arm x={shoulder.x} y={shoulder.y} side={side} angle={-side * angle} />
}

export const poseDefinitions: Record<BiloPose, PoseDefinition> = {
  welcome: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="wink"
        blink
        back={<RestingArm side={1} />}
        over={<Arm {...LEFT} angle={105} bend={30} hand="open" />}
        props={
          <>
            <Sparkles x={28} y={104} rotate={-42} />
            <Star x={200} y={50} size={0.9} />
          </>
        }
      />
    ),
  },
  happy: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="happy"
        behind={<Confetti />}
        back={
          <>
            <Arm {...LEFT} angle={108} bend={22} hand="open" />
            <Arm {...RIGHT} angle={-108} bend={-22} hand="open" />
          </>
        }
      />
    ),
  },
  notification: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="bright"
        back={<RestingArm side={-1} />}
        front={
          <Arm {...RIGHT} angle={-90} bend={-50} hand="grip">
            <g transform="rotate(140) translate(0 27) rotate(-14) scale(1.2)">
              <Bell />
            </g>
          </Arm>
        }
        props={<Sparkles x={220} y={126} rotate={48} size={0.75} />}
      />
    ),
  },
  empty: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="curious"
        tilt={4}
        back={<RestingArm side={-1} />}
        front={
          <>
            <g transform="translate(186 172) rotate(8) scale(1.25)">
              <Clipboard />
            </g>
            <Arm {...RIGHT} angle={-18} hand="grip" />
          </>
        }
        props={<QuestionBubble x={34} y={36} />}
      />
    ),
  },
  error: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="apologetic"
        sitting
        tilt={-5}
        front={
          <>
            <Arm {...LEFT} angle={10} bend={-45} hand="mitten" />
            <Arm {...RIGHT} angle={-10} bend={45} hand="mitten" />
          </>
        }
        over={<SweatDrop x={180} y={50} />}
        props={<AlertBadge x={208} y={42} />}
      />
    ),
  },
  loading: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="calm"
        bob
        back={<RestingArm side={-1} />}
        front={
          <Arm {...RIGHT} angle={-10} bend={-118} hand="grip">
            <g transform="rotate(128) translate(3 -9) scale(1.1)">
              <Mug />
            </g>
          </Arm>
        }
      />
    ),
  },
  thinking: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="thinking"
        tilt={-6}
        back={<RestingArm side={-1} />}
        over={<Arm {...RIGHT} angle={-25} bend={165} hand="mitten" />}
        props={<QuestionBubble x={206} y={40} />}
      />
    ),
  },
  tip: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="bright"
        back={
          <>
            <RestingArm side={-1} />
            <Arm {...RIGHT} angle={-100} bend={-30} hand="open" />
          </>
        }
        props={<Lightbulb x={204} y={62} />}
      />
    ),
  },
  offline: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="sleepy"
        sitting
        tilt={6}
        front={
          <>
            <Arm {...LEFT} angle={10} bend={-45} hand="mitten" />
            <Arm {...RIGHT} angle={-10} bend={45} hand="mitten" />
          </>
        }
        props={
          <>
            <WifiOffSign x={38} y={46} />
            <Zzz x={180} y={34} />
          </>
        }
      />
    ),
  },
  security: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="focused"
        back={
          <>
            <RestingArm side={-1} />
            <Arm {...RIGHT} angle={-50} bend={40} fore={14} hand="grip" />
          </>
        }
        front={
          <g transform="translate(178 168) scale(1.2)">
            <Shield />
          </g>
        }
      />
    ),
  },
  search: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="curious"
        back={<RestingArm side={-1} />}
        front={<Arm {...RIGHT} angle={-80} bend={-119} hand="none" />}
        over={
          <>
            <g transform="translate(139 86) rotate(-37) scale(1.05)">
              <MagnifyingGlass
                lens={
                  <g transform="rotate(37)">
                    <BigEye />
                  </g>
                }
              />
            </g>
            <HandAt x={166} y={122} rotate={-37} side={1} />
          </>
        }
      />
    ),
  },
  mark: {
    viewBox: '36 -12 168 168',
    render: () => <Head expression="happy" />,
  },
}
