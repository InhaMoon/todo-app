import { APK_URL, APK_VERSION } from '../lib/apk'
import { IconArrowRight, IconCheck, IconFlame, IconPlus, IconRepeat, IconShield, IconStar, IconX } from './Icons'
import { Mino } from './Celebration'
import { Mv, Stage, type Frames } from './Motion'

/* 조각들 */

const card = 'flex items-center gap-1.5 rounded-lg border border-line bg-card px-2 text-[11px] font-medium shadow-sm'
const ring = 'h-3.5 w-3.5 shrink-0 rounded-full border-[1.5px] border-sub/50'

/** 할 일 한 줄 */
const Row = ({ k, w = 120, children }: { k: Frames; w?: number; children: React.ReactNode }) => (
  <Mv k={k} className={`${card} h-6`} style={{ width: w }}>
    <span className={ring} />
    <span className="truncate">{children}</span>
  </Mv>
)
/** 완료 표시가 켜지는 모습 */
const Tick = ({ x, y, at, size = 14 }: { x: number; y: number; at: number; size?: number }) => (
  <Mv
    k={[
      [0, { x, y, o: 0, s: 0.3 }],
      [at, {}],
      [at + 3, { o: 1, s: 1.25 }],
      [at + 6, { s: 1 }],
    ]}
    className="z-10 flex items-center justify-center rounded-full bg-accent text-on-accent"
    style={{ width: size, height: size }}
  >
    <IconCheck className="h-2.5 w-2.5" />
  </Mv>
)
/** 손가락. press 구간에서 눌린 모습이 된다 */
const Finger = ({ k, press }: { k: Frames; press: [number, number][] }) => (
  <Mv k={k} className="z-30">
    <Mv
      k={[
        [0, { s: 1, bg: 'sub', o: 0.7 }],
        ...press.flatMap(([a, b]): Frames => [
          [a - 1, { s: 1, bg: 'sub', o: 0.7 }],
          [a, { s: 0.7, bg: 'flame' }],
          [b, {}],
          [b + 1, { s: 1, bg: 'sub', o: 0.7 }],
        ]),
      ]}
      className="-ml-2.5 -mt-2.5 h-5 w-5 rounded-full border-2 border-card shadow-md"
    />
  </Mv>
)
/** 나타났다 사라지지 않는 글자나 상자 */
const Show = ({
  x,
  y,
  at,
  until,
  className = '',
  children,
}: {
  x: number
  y: number
  at: number
  until?: number
  className?: string
  children?: React.ReactNode
}) => (
  <Mv
    k={[
      [0, { x, y, o: 0, s: 0.9 }],
      [at, {}],
      [at + 4, { o: 1, s: 1 }],
      ...(until
        ? ([
            [until, {}],
            [until + 3, { o: 0 }],
          ] as Frames)
        : []),
    ]}
    className={className}
  >
    {children}
  </Mv>
)
const Col = ({ x, title, on }: { x: number; title: string; on?: boolean }) => (
  <span
    className={`absolute top-2 h-[120px] w-[128px] rounded-xl border p-1.5 text-[11px] font-bold ${on ? 'border-accent/60 bg-today' : 'border-line bg-card/50'}`}
    style={{ left: x }}
  >
    {title}
  </span>
)

/* 장면들. 무대는 280 × 136 */

const Add = () => (
  <>
    <span className="absolute left-10 top-4 h-7 w-[200px] rounded-lg border border-dashed border-accent bg-card" />
    <Show x={52} y={24} at={0} until={8} className="text-[11px] text-sub">
      + 할 일 추가
    </Show>
    <Mv
      k={[
        [0, { x: 52, y: 23, w: 0 }],
        [12, {}],
        [40, { w: 62 }],
        [46, {}],
        [47, { o: 0 }],
      ]}
      className="overflow-hidden whitespace-nowrap text-[12px] font-medium"
    >
      우유 사기
    </Mv>
    <Row
      w={200}
      k={[
        [0, { x: 40, y: 30, o: 0 }],
        [46, {}],
        [54, { y: 56, o: 1 }],
      ]}
    >
      우유 사기
    </Row>
    <Row
      w={200}
      k={[
        [0, { x: 40, y: 56 }],
        [46, {}],
        [54, { y: 86 }],
      ]}
    >
      산책하기
    </Row>
  </>
)
const Done = () => (
  <>
    <Mv
      k={[
        [0, { x: 40, y: 30, bg: 'card' }],
        [38, {}],
        [42, { bg: 'done' }],
      ]}
      className={`${card} h-8`}
      style={{ width: 200 }}
    >
      <span className={ring} />
      산책하기
    </Mv>
    <Tick x={48.5} y={39} at={38} />
    <Finger
      k={[
        [0, { x: 180, y: 110 }],
        [30, { x: 56, y: 46 }],
        [46, {}],
        [62, { x: 150, y: 116 }],
      ]}
      press={[[36, 41]]}
    />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <Mv
        key={i}
        k={[
          [0, { x: 80 + i * 17, y: 82, o: 0 }],
          [38, {}],
          [41, { o: 1 }],
          [44 + i * 3, { r: 0 }],
          [49 + i * 3, { r: i === 5 ? 90 : 62 }],
          [88, {}],
          [93, { o: 0 }],
        ]}
        className="h-7 w-2 rounded-[3px] bg-accent"
        style={{ transformOrigin: '100% 100%' }}
      />
    ))}
  </>
)
const Three = () => {
  const names = ['설거지', '보고서', '운동', '전화하기']
  return (
    <>
      <Show
        x={36}
        y={4}
        at={62}
        className="h-[96px] w-[208px] rounded-xl border-2 border-accent/50 bg-accent/10 px-2 pt-0.5 text-[10px] font-bold"
      >
        오늘의 3
      </Show>
      {names.map((n, i) => (
        <Mv
          key={n}
          k={[
            [0, { x: 44, y: 8 + i * 31 }],
            [62, {}],
            [72, { y: i ? 20 + (i - 1) * 26 : 108, o: i ? 1 : 0.55 }],
          ]}
          className={`${card} h-6`}
          style={{ width: 192 }}
        >
          <span className={ring} />
          <span className="flex-1">{n}</span>
          <span className="relative h-4 w-4 text-sub/60">
            <IconStar className="absolute h-4 w-4" hollow />
            {i > 0 && (
              <Mv
                k={[
                  [0, { o: 0, s: 0.4 }],
                  [i * 17, {}],
                  [i * 17 + 3, { o: 1, s: 1.4 }],
                  [i * 17 + 6, { s: 1 }],
                ]}
                className="text-accent"
              >
                <IconStar className="h-4 w-4" />
              </Mv>
            )}
          </span>
        </Mv>
      ))}
      <Finger
        k={[
          [0, { x: 250, y: 110 }],
          [14, { x: 220, y: 52 }],
          [22, {}],
          [31, { x: 220, y: 83 }],
          [39, {}],
          [48, { x: 220, y: 114 }],
          [57, {}],
          [70, { x: 262, y: 120 }],
        ]}
        press={[
          [17, 20],
          [34, 37],
          [51, 54],
        ]}
      />
    </>
  )
}
const Move = () => (
  <>
    <Col x={6} title="오늘" on />
    <Col x={146} title="내일" />
    <Row
      w={112}
      k={[
        [0, { x: 14, y: 30 }],
        [28, {}],
        [32, { s: 1.06 }],
        [58, { x: 154, y: 58 }],
        [64, {}],
        [67, { s: 1, y: 60 }],
      ]}
    >
      장보기
    </Row>
    <Row
      w={112}
      k={[
        [0, { x: 14, y: 60 }],
        [40, {}],
        [48, { y: 30 }],
      ]}
    >
      운동
    </Row>
    <Row w={112} k={[[0, { x: 154, y: 30 }]]}>
      청소
    </Row>
    <Finger
      k={[
        [0, { x: 120, y: 118 }],
        [16, { x: 74, y: 44 }],
        [32, {}],
        [58, { x: 214, y: 72 }],
        [66, {}],
        [80, { x: 250, y: 118 }],
      ]}
      press={[[18, 64]]}
    />
  </>
)
const drop = (side: 'nest' | 'link') => {
  const nest = side === 'nest'
  const x = nest ? 86 : 196
  const Scene = () => (
    <>
      <Row w={208} k={[[0, { x: 36, y: 20 }]]}>
        여행 준비
      </Row>
      <Show x={36} y={18} at={36} until={62} className="z-20 flex h-7 w-[208px] gap-1 text-[10px] font-bold">
        <span
          className={`flex flex-1 items-center justify-center rounded-md border-2 border-accent ${nest ? 'bg-accent text-on-accent' : 'border-dashed bg-card text-sub'}`}
        >
          └ 하위로
        </span>
        <span
          className={`flex flex-1 items-center justify-center rounded-md border-2 border-accent ${nest ? 'border-dashed bg-card text-sub' : 'bg-accent text-on-accent'}`}
        >
          ↓ 이어서
        </span>
      </Show>
      <Mv
        k={[
          [0, { x: 36, y: 84, w: 208 }],
          [20, {}],
          [38, { x: x - 60, y: 40, w: 140, o: 0.75 }],
          [62, {}],
          [70, { x: nest ? 60 : 36, y: 56, w: nest ? 184 : 208, o: 1 }],
        ]}
        className={`${card} z-10 h-6`}
      >
        <span className={ring} />
        {nest ? '짐 싸기' : '짐 풀기'}
      </Mv>
      <Show x={nest ? 45 : 134} y={nest ? 42 : 40} at={70} className="text-sm font-bold leading-none text-accent">
        {nest ? '└' : '↓'}
      </Show>
      <Finger
        k={[
          [0, { x: 200, y: 124 }],
          [14, { x: 100, y: 96 }],
          [20, {}],
          [38, { x, y: 36 }],
          [62, {}],
          [80, { x: 240, y: 120 }],
        ]}
        press={[[16, 61]]}
      />
    </>
  )
  return Scene
}
const Nest = drop('nest')
const Link = drop('link')
const Detail = () => (
  <>
    <Row w={200} k={[[0, { x: 40, y: 12 }]]}>
      운동
    </Row>
    <Mv
      k={[
        [0, { x: 40, y: 140 }],
        [28, {}],
        [36, { y: 42 }],
      ]}
      className="z-10 h-[100px] w-[200px] rounded-t-xl border border-line bg-card p-2.5 text-[10px] shadow-lg"
    >
      <b className="text-[12px]">운동</b>
      <span className="mt-1.5 grid grid-cols-3 gap-1 text-center">
        {['날짜', '반복', '상위 계획'].map((t) => (
          <span key={t} className="rounded-md bg-paper py-1">
            {t}
          </span>
        ))}
      </span>
      <span className="mt-1.5 flex justify-end gap-1">
        {[
          <IconStar key="s" className="h-3 w-3" hollow />,
          <IconPlus key="p" className="h-3 w-3" />,
          <IconArrowRight key="a" className="h-3 w-3" />,
          <IconX key="x" className="h-3 w-3 text-danger" />,
        ].map((icon, i) => (
          <span key={i} className="flex h-6 w-6 items-center justify-center rounded-md bg-paper">
            {icon}
          </span>
        ))}
      </span>
    </Mv>
    <Finger
      k={[
        [0, { x: 220, y: 100 }],
        [18, { x: 100, y: 25 }],
        [30, {}],
        [44, { x: 80, y: 84 }],
        [56, {}],
        [62, { x: 140, y: 84 }],
        [74, {}],
        [80, { x: 200, y: 84 }],
      ]}
      press={[[22, 27]]}
    />
  </>
)
const Trace = () => (
  <>
    <Col x={6} title="어제" />
    <Col x={146} title="오늘" on />
    <Mv
      k={[
        [0, { x: 14, y: 40, o: 0 }],
        [36, {}],
        [40, { o: 1 }],
      ]}
      className="flex h-6 w-[112px] items-center rounded-lg border border-dashed border-warn/60 px-2 text-[11px] text-sub line-through"
    >
      보고서
    </Mv>
    <Row
      w={112}
      k={[
        [0, { x: 14, y: 40 }],
        [24, {}],
        [48, { x: 154, y: 64 }],
      ]}
    >
      보고서
    </Row>
    <Mv
      k={[
        [0, { x: 126, y: 52, w: 0, r: 40 }],
        [48, {}],
        [60, { w: 34 }],
      ]}
      className="z-10 h-0.5 rounded bg-warn"
      style={{ transformOrigin: '0 50%' }}
    />
  </>
)
const Swipe = () => (
  <>
    <Mv
      k={[
        [0, { x: 76 }],
        [22, {}],
        [40, { x: -64 }],
        [62, {}],
        [80, { x: 76 }],
      ]}
    >
      <Col x={0} title="오늘" on />
      <Col x={140} title="내일" />
      <Col x={-140} title="어제" />
    </Mv>
    <Finger
      k={[
        [0, { x: 200, y: 90 }],
        [20, {}],
        [40, { x: 80 }],
        [58, {}],
        [80, { x: 220 }],
      ]}
      press={[
        [18, 40],
        [60, 80],
      ]}
    />
  </>
)
const Cal = ({ children }: { children?: React.ReactNode }) => (
  <>
    <span className="absolute left-2 top-3 grid w-[118px] grid-cols-7 gap-y-1.5 rounded-xl border border-line bg-card p-1.5 text-center text-[9px] text-sub">
      {Array.from({ length: 28 }, (_, i) => (
        <span key={i} className="h-4 leading-4">
          {i + 1}
        </span>
      ))}
    </span>
    {children}
  </>
)
const Goal = () => (
  <Cal>
    <span className="absolute left-[130px] top-[42px] flex h-5 w-5 items-center justify-center rounded-md bg-accent/10 text-accent">
      <IconPlus className="h-3.5 w-3.5" />
    </span>
    <Mv
      k={[
        [0, { x: 151, y: 52, w: 0 }],
        [30, {}],
        [38, { w: 14 }],
      ]}
      className="h-0.5 bg-accent"
    />
    <Show x={166} y={36} at={36} className={`${card} h-8 w-[106px]`}>
      <span className={ring} />
      <span className="relative">
        <Mv
          k={[
            [0, { y: -8, w: 0 }],
            [42, {}],
            [64, { w: 70 }],
          ]}
          className="overflow-hidden whitespace-nowrap"
        >
          책 한 권 읽기
        </Mv>
      </span>
    </Show>
    <Finger
      k={[
        [0, { x: 230, y: 116 }],
        [22, { x: 140, y: 52 }],
        [32, {}],
        [46, { x: 230, y: 110 }],
      ]}
      press={[[25, 29]]}
    />
  </Cal>
)
const Plant = () => (
  <Cal>
    <Mv
      k={[
        [0, { x: 58, y: 63, o: 0 }],
        [60, {}],
        [62, { o: 1 }],
      ]}
      className="h-5 w-4 rounded bg-accent/30"
    />
    <span className={`${card} absolute left-[146px] top-4 h-8 w-[126px]`}>
      <span className={ring} />책 한 권 읽기
    </span>
    <Mv
      k={[
        [0, { x: 146, y: 16, o: 0 }],
        [24, {}],
        [27, { o: 0.9 }],
        [56, { x: 30, y: 60, s: 0.7 }],
        [62, {}],
        [65, { o: 0 }],
      ]}
      className={`${card} z-10 h-8 w-[126px]`}
    >
      책 한 권 읽기
    </Mv>
    <Show x={150} y={78} at={66} className="flex items-center gap-1 text-[11px] font-bold text-accent">
      <IconCheck className="h-3.5 w-3.5" /> 그날 할 일이 생김
    </Show>
    <Finger
      k={[
        [0, { x: 240, y: 116 }],
        [18, { x: 200, y: 34 }],
        [27, {}],
        [56, { x: 66, y: 74 }],
        [64, {}],
        [78, { x: 180, y: 120 }],
      ]}
      press={[[21, 61]]}
    />
  </Cal>
)
const Hold = () => (
  <>
    <Mv
      k={[
        [0, { x: 40, y: 12 }],
        [30, {}],
        [34, { s: 1.05 }],
        [60, { x: -30, y: 84, s: 0.8 }],
        [66, {}],
        [69, { o: 0 }],
      ]}
      className={`${card} z-10 h-7 w-[200px]`}
    >
      <span className="flex-1">사진 정리</span>
      <IconPlus className="h-3.5 w-3.5 text-sub" />
    </Mv>
    <Mv
      k={[
        [0, { x: 100, y: 10, s: 0.2, o: 0 }],
        [14, {}],
        [16, { o: 0.5 }],
        [30, { s: 1.3 }],
        [33, { o: 0 }],
      ]}
      className="z-20 h-8 w-8 rounded-full border-[3px] border-flame"
    />
    <Show
      x={12}
      y={78}
      at={32}
      className="grid w-[256px] grid-cols-2 gap-2 text-center text-[11px] font-bold text-accent"
    >
      <span className="flex h-12 items-center justify-center rounded-xl border-2 border-dashed border-accent bg-accent/15">
        일일계획으로
      </span>
      <span className="flex h-12 items-center justify-center rounded-xl border-2 border-dashed border-accent bg-card">
        장기계획으로
      </span>
    </Show>
    <Finger
      k={[
        [0, { x: 200, y: 60 }],
        [12, { x: 116, y: 26 }],
        [34, {}],
        [60, { x: 74, y: 100 }],
        [70, {}],
        [84, { x: 180, y: 60 }],
      ]}
      press={[[14, 66]]}
    />
  </>
)
const Again = () => (
  <>
    <span className="absolute left-[34px] top-3 flex items-center gap-1 text-[12px] font-bold">
      <IconRepeat className="h-3.5 w-3.5 text-accent" /> 물 마시기
    </span>
    {['일', '월', '화', '수', '목', '금', '토'].map((d, i) => {
      const at = i === 1 ? 20 : i === 3 ? 36 : i === 5 ? 52 : 0
      return (
        <span key={d}>
          <span
            className="absolute top-9 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-card text-[11px]"
            style={{ left: 34 + i * 31 }}
          >
            {d}
          </span>
          {at > 0 && (
            <>
              <Show
                x={34 + i * 31}
                y={36}
                at={at}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-on-accent"
              >
                {d}
              </Show>
              <Mv
                k={[
                  [0, { x: 34 + i * 31, y: 62, o: 0 }],
                  [62, {}],
                  [70, { y: 84, o: 1 }],
                ]}
                className="flex h-7 w-6 items-center justify-center rounded-md border border-line bg-card shadow-sm"
              >
                <span className={ring} />
              </Mv>
            </>
          )}
        </span>
      )
    })}
    <Finger
      k={[
        [0, { x: 20, y: 110 }],
        [18, { x: 77, y: 50 }],
        [25, {}],
        [34, { x: 139 }],
        [41, {}],
        [50, { x: 201 }],
        [57, {}],
        [70, { x: 262, y: 116 }],
      ]}
      press={[
        [20, 23],
        [36, 39],
        [52, 55],
      ]}
    />
  </>
)
const Attend = () => (
  <>
    {['지난 할 일 모두 정리', '오늘 할 일 하나 완료'].map((t, i) => (
      <span key={t} className={`${card} absolute left-3 h-7 w-[150px]`} style={{ top: 32 + i * 38 }}>
        <span className={ring} />
        {t}
      </span>
    ))}
    <Tick x={20.5} y={39} at={18} />
    <Tick x={20.5} y={77} at={38} />
    <Mv
      k={[
        [0, { x: 176, y: 30, o: 1 }],
        [46, {}],
        [48, { o: 0 }],
      ]}
      className="flex items-center text-sub"
    >
      <IconFlame className="h-14 w-14" />
      <b className="text-3xl">6</b>
    </Mv>
    <Mv
      k={[
        [0, { x: 176, y: 30, o: 0, s: 0.5 }],
        [46, {}],
        [51, { o: 1, s: 1.25 }],
        [56, { s: 1 }],
      ]}
      className="flex items-center text-flame"
    >
      <IconFlame className="h-14 w-14" />
      <b className="text-3xl">7</b>
    </Mv>
    <Finger
      k={[
        [0, { x: 130, y: 120 }],
        [12, { x: 28, y: 46 }],
        [22, {}],
        [32, { x: 28, y: 84 }],
        [42, {}],
        [54, { x: 130, y: 124 }],
      ]}
      press={[
        [16, 19],
        [36, 39],
      ]}
    />
  </>
)
const Shield = () => (
  <>
    {Array.from({ length: 9 }, (_, i) => (
      <span key={i} className="absolute top-14 h-5 w-5 rounded-full bg-line" style={{ left: 18 + i * 28 }} />
    ))}
    {[0, 1, 2, 3, 4, 5, 6, 8].map((i) => (
      <Show key={i} x={18 + i * 28} y={56} at={i === 8 ? 74 : 4 + i * 5} className="h-5 w-5 rounded-full bg-accent" />
    ))}
    <Mv
      k={[
        [0, { x: 184, y: 14, o: 0, s: 0.4 }],
        [38, {}],
        [43, { o: 1, s: 1.3 }],
        [48, { s: 1 }],
        [56, {}],
        [66, { x: 211, y: 53 }],
      ]}
      className="z-10 text-flame"
    >
      <IconShield className="h-7 w-7" />
    </Mv>
    <Show x={56} y={96} at={68} className="text-[11px] font-bold text-accent">
      하루 쉬어도 연속 유지
    </Show>
  </>
)
const Clean = () => (
  <>
    {['장보기', '보고서'].map((t, i) => (
      <Mv
        key={t}
        k={
          i
            ? [
                [0, { x: 34, y: 20, s: 0.94, o: 0.6 }],
                [40, {}],
                [48, { y: 12, s: 1, o: 1 }],
                [66, {}],
                [76, { x: 34, y: 150, o: 0 }],
              ]
            : [
                [0, { x: 34, y: 12 }],
                [30, {}],
                [42, { x: 260, o: 0 }],
              ]
        }
        className="h-[92px] w-[212px] rounded-xl border border-line bg-card p-2.5 text-[10px] shadow-md"
        style={{ zIndex: 2 - i }}
      >
        <b className="text-[12px]">{t}</b> <span className="text-sub">어제</span>
        <span className="mt-1.5 grid grid-cols-2 gap-1 text-center font-semibold">
          <span className="rounded-md bg-accent py-1 text-on-accent">오늘로 이월</span>
          <span className="rounded-md border border-accent py-1 text-accent">완료했음</span>
          <span className="rounded-md border border-line py-1">대기</span>
          <span className="rounded-md border border-line py-1 text-danger">포기</span>
        </span>
      </Mv>
    ))}
    <Show x={92} y={56} at={76} className="text-[13px] font-bold text-accent">
      정리 끝!
    </Show>
    <Finger
      k={[
        [0, { x: 200, y: 124 }],
        [22, { x: 84, y: 54 }],
        [32, {}],
        [58, { x: 84, y: 78 }],
        [68, {}],
        [80, { x: 230, y: 120 }],
      ]}
      press={[
        [25, 30],
        [61, 66],
      ]}
    />
  </>
)
const Stat = () => (
  <>
    {[30, 52, 44, 70, 60, 84, 96].map((h, i) => (
      <span
        key={i}
        className="absolute bottom-6 w-5 overflow-hidden rounded-t-md"
        style={{ left: 40 + i * 30, height: h }}
      >
        <Mv
          k={[
            [0, { y: 100 }],
            [6 + i * 5, {}],
            [20 + i * 5, { y: 0 }],
          ]}
          className="h-full w-full bg-accent"
        />
      </span>
    ))}
    <span className="absolute bottom-5 left-8 h-0.5 w-[216px] bg-line" />
  </>
)
const Conf = () => (
  <>
    {(
      [
        ['#ffffff', '#2563eb'],
        ['#0f0f10', '#ededed'],
        ['#0b0716', '#2ef2c0'],
        ['#f4f1ea', '#4a6a56'],
      ] as const
    ).map(([bg, fg], i) => (
      <span
        key={bg}
        className="absolute top-4 flex h-9 w-12 items-center justify-center rounded-lg border border-line"
        style={{ left: 34 + i * 55, background: bg }}
      >
        <span className="h-4 w-4 rounded-full" style={{ background: fg }} />
      </span>
    ))}
    <Mv
      k={[
        [0, { x: 31, y: 13 }],
        [20, {}],
        [24, { x: 86 }],
        [44, {}],
        [48, { x: 141 }],
        [72, {}],
        [76, { x: 31 }],
      ]}
      className="h-[42px] w-[54px] rounded-xl border-2 border-accent"
    />
    <span className={`${card} absolute left-[34px] top-[72px] h-8 w-[214px] justify-between`}>
      하루 시작 시각 <b className="text-accent">02:00</b>
    </span>
    <Finger
      k={[
        [0, { x: 58, y: 34 }],
        [18, { x: 113 }],
        [40, {}],
        [46, { x: 168 }],
        [70, {}],
        [74, { x: 58 }],
      ]}
      press={[
        [20, 23],
        [47, 50],
        [74, 77],
      ]}
    />
  </>
)
const Phone = () => (
  <>
    <span className="absolute left-10 top-2 h-[130px] w-[200px] rounded-2xl border-2 border-line bg-card p-2">
      <span className="flex items-center gap-1.5 text-flame">
        <Mino className="h-8" />
        <IconFlame className="h-7 w-7" />
        <b className="text-2xl leading-none">7</b>
        <span className="text-[10px] font-bold text-ink">하나만 톡 넘겨요</span>
      </span>
    </span>
    <Row w={180} k={[[0, { x: 50, y: 56 }]]}>
      운동
    </Row>
    <Row w={180} k={[[0, { x: 50, y: 88 }]]}>
      보고서
    </Row>
    <Tick x={58.5} y={61} at={36} />
    <Finger
      k={[
        [0, { x: 220, y: 124 }],
        [30, { x: 66, y: 68 }],
        [42, {}],
        [58, { x: 200, y: 124 }],
      ]}
      press={[[34, 38]]}
    />
  </>
)

const GROUPS: { name: string; items: [string, string, () => React.ReactNode][] }[] = [
  {
    name: '일일계획',
    items: [
      ['추가', '칸에 적고 Enter.', Add],
      ['완료', '동그라미를 누르면 끝.', Done],
      ['오늘의 3', '별 3개를 고르면 크게 보이고 나머지는 접힙니다.', Three],
      ['날짜와 순서 바꾸기', '꾹 눌러 끌어다 놓습니다. 화면 끝에 대면 다음 날로 넘어갑니다.', Move],
      ['하위 계획', '다른 할 일의 왼쪽 절반에 놓습니다.', Nest],
      ['이어서 하기', '오른쪽 절반에 놓으면 순서가 묶입니다.', Link],
      ['자세히', '이름을 누르면 날짜, 반복, 상위 계획, 포기, 삭제가 있습니다.', Detail],
      ['이월 화살표', '미룬 할 일은 옮겨 간 자리가 선으로 남습니다.', Trace],
      ['날짜 넘기기', '옆으로 밉니다. "오늘"을 누르면 돌아옵니다.', Swipe],
    ],
  },
  {
    name: '장기계획',
    items: [
      ['목표 적기', '주 옆의 +로 주간 목표를, 위 칸에 월간과 연간 목표를 적습니다.', Goal],
      ['목표를 할 일로', '목표를 달력 날짜에 놓으면 그날 할 일이 됩니다.', Plant],
    ],
  },
  {
    name: '대기',
    items: [
      ['넘기기', '꾹 누르거나 끌어서 일일계획, 장기계획으로 보냅니다.', Hold],
      ['반복', '요일이나 날짜를 고르면 알아서 생깁니다.', Again],
    ],
  },
  {
    name: '출석',
    items: [
      ['출석 조건', '지난 할 일을 정리하고, 오늘 할 일을 하나 완료하면 출석입니다.', Attend],
      ['지난 할 일 정리', '며칠을 쉬었어도 밀린 날이 모두 나옵니다.', Clean],
      ['보호권', '7일 출석마다 1개, 최대 2개. 빠진 날에 저절로 쓰입니다.', Shield],
    ],
  },
  {
    name: '그 밖',
    items: [
      ['통계', '해낸 것이 쌓이는 모습을 봅니다.', Stat],
      ['설정', '테마, 효과음, 하루 시작 시각, 비밀번호를 바꿉니다.', Conf],
      ['안드로이드 위젯', '홈 화면에서 바로 완료합니다. 출석 전에는 알림이 옵니다.', Phone],
    ],
  },
]

/** 움직이는 사용법 */
export default function Guide({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 md:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="사용법"
        onClick={(e) => e.stopPropagation()}
        className="flex h-dvh w-full max-w-3xl flex-col bg-card shadow-xl md:h-auto md:max-h-[90dvh] md:rounded-2xl"
      >
        <div className="flex items-center gap-1 border-b border-line px-3 py-2">
          <h2 className="mr-1 shrink-0 text-base font-bold">사용법</h2>
          <div className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto">
            {GROUPS.map((g) => (
              <button
                key={g.name}
                onClick={() => document.getElementById(`guide-${g.name}`)?.scrollIntoView({ behavior: 'smooth' })}
                className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs text-sub hover:text-ink"
              >
                {g.name}
              </button>
            ))}
          </div>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-paper"
          >
            <IconX className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3 md:p-4">
          {GROUPS.map((g) => (
            <section key={g.name} id={`guide-${g.name}`} className="space-y-2">
              <h3 className="text-sm font-bold text-accent">{g.name}</h3>
              <ul className="grid gap-3 md:grid-cols-2">
                {g.items.map(([title, text, Scene]) => (
                  <li key={title} className="rounded-2xl border border-line p-2">
                    <Stage label={`${title} 움직이는 그림`}>
                      <Scene />
                    </Stage>
                    <p className="px-1 pt-2 text-sm">
                      <b>{title}</b> <span className="text-sub">{text}</span>
                    </p>
                    {Scene === Phone && (
                      <a href={APK_URL} className="mt-1 block px-1 text-sm font-semibold text-accent underline">
                        위젯 앱 받기 ({APK_VERSION})
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
