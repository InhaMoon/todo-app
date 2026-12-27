import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'

/**
 * 상하 스크롤 영역. 손가락·휠·관성은 브라우저의 스크롤을 그대로 쓰되, 보이는 내용은 고정된 창 안에서 직접 옮긴다.
 * 브라우저가 내용을 먼저 옮겨 버리면 화살표가 한 박자 늦으므로, 내용과 화살표를 같은 프레임에 함께 그리기 위한 구조다.
 */
export default function SyncScroll({
  contentRef,
  children,
}: {
  contentRef: RefObject<HTMLDivElement | null>
  children: ReactNode
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const spacer = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const box = scroller.current
    const space = spacer.current
    const content = contentRef.current
    if (!box || !space || !content) return
    const move = () => {
      content.style.transform = `translateY(${-box.scrollTop}px)`
    }
    const measure = () => {
      space.style.height = `${content.offsetHeight}px`
      move()
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(content)
    box.addEventListener('scroll', move)
    return () => {
      ro.disconnect()
      box.removeEventListener('scroll', move)
    }
  }, [contentRef])

  return (
    <div
      ref={scroller}
      data-col-body
      className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain"
      style={{ containerType: 'size' }}
    >
      {/* 짧은 목록도 상하 스크롤로 인식되게 해서, 세로로 쓸 때 옆 날짜로 넘어가지 않게 한다 */}
      <div ref={spacer} className="pointer-coarse:min-h-[calc(100%+1px)]">
        <div className="sticky top-0 h-[100cqh] overflow-clip">
          <div ref={contentRef} className="relative space-y-1.5 pr-0.5 will-change-transform">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
