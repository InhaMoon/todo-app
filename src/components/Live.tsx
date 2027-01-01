import { useEffect, useState } from 'react'
import { onSay } from '../lib/announce'

/** 추가·완료·이동 결과를 화면 낭독기가 읽는 자리 */
export default function Live() {
  const [text, setText] = useState('')
  useEffect(() => {
    onSay(setText)
    return () => onSay(null)
  }, [])
  return (
    <p role="status" className="sr-only">
      {text}
    </p>
  )
}
