import type { ReactNode } from 'react'
import type { Point } from './geometry'
import {
  AlertBadge,
  Arm,
  ArmShadow,
  Bell,
  BigEye,
  type BiloExpression,
  CastShadow,
  Clipboard,
  Confetti,
  GroundShadow,
  Head,
  Lightbulb,
  MagnifyingGlass,
  Mug,
  QuestionBubble,
  Shield,
  Shorts,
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

/** The shoulder joints, in the standing frame. */
const LEFT: Point = [89, 146]
const RIGHT: Point = [151, 146]

interface FigureProps {
  expression: BiloExpression
  sitting?: boolean
  /** Head tilt in degrees. */
  tilt?: number
  /** The head sinks a little into the shoulders (apologetic). */
  slump?: boolean
  blink?: boolean
  /** A gentle up-and-down bob (loading only). */
  bob?: boolean
  /** Behind everything, in canvas coordinates. */
  behind?: ReactNode
  /** Behind the body (arms by the side), in BILO's frame. */
  back?: ReactNode
  /** Shadows cast on the body by what is in front of it. */
  bodyShadows?: ReactNode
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
  slump,
  blink,
  bob,
  behind,
  back,
  bodyShadows,
  front,
  over,
  props,
}: FigureProps) {
  return (
    <>
      {sitting ? <GroundShadow cy={234} rx={54} /> : <GroundShadow />}
      {behind}
      <g className={bob ? 'motion-safe:animate-bilo-bob' : undefined}>
        <g transform={sitting ? 'translate(0 10)' : undefined}>
          {back}
          {!sitting && <StandingLegs />}
          <Shorts />
          <Torso shadows={bodyShadows} />
          {sitting && <SittingLegs />}
          {front}
          <g transform={slump ? 'translate(0 3)' : undefined}>
            <Head expression={expression} tilt={tilt} blink={blink} />
          </g>
          {over}
        </g>
        {props}
      </g>
    </>
  )
}

/** An arm hanging by the side, slightly away from the body. */
function RestingArm({ side }: { side: -1 | 1 }) {
  const [x, y] = side === -1 ? LEFT : RIGHT
  return <Arm side={side} from={[x, y]} via={[x + side * 10, 168]} to={[x + side * 12, 187]} />
}

/** Arms resting on the knees, in front of the body (sitting). */
const lapArms = {
  left: { from: LEFT, elbow: [77, 164] as Point, to: [86, 172] as Point },
  right: { from: RIGHT, elbow: [163, 164] as Point, to: [154, 172] as Point },
}

function LapArms() {
  return (
    <>
      <Arm side={-1} {...lapArms.left} />
      <Arm side={1} {...lapArms.right} />
    </>
  )
}

function LapShadows() {
  return (
    <>
      <ArmShadow {...lapArms.left} />
      <ArmShadow {...lapArms.right} />
    </>
  )
}

const wave = { from: LEFT, via: [60, 150] as Point, to: [46, 124] as Point }
/** The elbow bends in front of the belly and the forearm rises to the face. */
const chin = { from: RIGHT, elbow: [147, 184] as Point, to: [130, 153] as Point }
const lens = { from: RIGHT, elbow: [150, 186] as Point, to: [146, 136] as Point }
const mug = { from: RIGHT, elbow: [175, 182] as Point, to: [171, 157] as Point }
const clipboard = { from: RIGHT, via: [166, 170] as Point, to: [168, 184] as Point }

export const poseDefinitions: Record<BiloPose, PoseDefinition> = {
  welcome: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="wink"
        blink
        back={<RestingArm side={1} />}
        bodyShadows={<ArmShadow {...wave} />}
        over={<Arm side={-1} {...wave} hand="open" />}
        props={
          <>
            <Sparkles x={26} y={102} rotate={-42} />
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
            <Arm side={-1} from={LEFT} via={[60, 148]} to={[48, 124]} hand="open" />
            <Arm side={1} from={RIGHT} via={[180, 148]} to={[192, 124]} hand="open" />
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
          <Arm side={1} from={RIGHT} via={[182, 152]} to={[194, 128]} hand="grip">
            <g transform="translate(197 144) rotate(-8) scale(1.2)">
              <Bell />
            </g>
          </Arm>
        }
        props={<Sparkles x={222} y={124} rotate={48} size={0.75} />}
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
        bodyShadows={<ArmShadow {...clipboard} />}
        front={
          <Arm side={1} {...clipboard} hand="grip">
            <g transform="translate(185 168) rotate(8) scale(1.2)">
              <Clipboard />
            </g>
          </Arm>
        }
        props={<QuestionBubble x={34} y={38} />}
      />
    ),
  },
  error: {
    viewBox: FULL_BODY,
    render: () => (
      <Figure
        expression="apologetic"
        sitting
        slump
        tilt={-7}
        bodyShadows={<LapShadows />}
        front={<LapArms />}
        over={<SweatDrop x={180} y={50} />}
        props={<AlertBadge x={208} y={44} />}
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
        bodyShadows={<ArmShadow {...mug} />}
        front={
          <Arm side={1} {...mug} hand="grip">
            <CastShadow cx={176} cy={150} rx={12} ry={14} />
            <g transform="translate(180 144) scale(1.1)">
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
        bodyShadows={<ArmShadow {...chin} />}
        over={<Arm side={1} {...chin} hand="fist" />}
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
            <Arm side={1} from={RIGHT} via={[180, 148]} to={[192, 124]} hand="open" />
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
        bodyShadows={<LapShadows />}
        front={<LapArms />}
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
            <Arm side={1} from={RIGHT} via={[170, 168]} to={[172, 178]} hand="grip" />
          </>
        }
        bodyShadows={<ellipse cx="160" cy="172" rx="9" ry="24" fill="#0A1E4A" opacity="0.28" />}
        front={
          <g transform="translate(177 168) scale(1.2)">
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
        bodyShadows={<ArmShadow {...lens} />}
        over={
          <Arm side={1} {...lens} hand="grip">
            <g transform="translate(140 86) rotate(-6) scale(1.05)">
              <MagnifyingGlass
                lens={
                  <g transform="rotate(6)">
                    <BigEye />
                  </g>
                }
              />
            </g>
          </Arm>
        }
      />
    ),
  },
  mark: {
    viewBox: '36 -12 168 168',
    render: () => <Head expression="happy" neck={false} />,
  },
}
