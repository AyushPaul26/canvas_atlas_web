/** The mix-up monster. It stands for the wrong idea, never for the student: it wakes on a wrong answer and is beaten by the right one. */
export type Foe = 'lurk' | 'fight' | 'laugh' | 'beaten';
export function Muddle({ is, count }: { is: Foe; count: number }) {
  return (
    <div className={'muddle ' + is} style={{ '--size': Math.min(1.35, 0.9 + count * 0.12) } as React.CSSProperties} aria-hidden="true">
      <svg viewBox="-80 -84 160 164">
        <g className="muddleBody">
          <path d="M-52 34C-78 14 -66 -18 -50 -26C-58 -58 -24 -66 -14 -56C-4 -82 34 -76 36 -54C64 -56 70 -24 58 -10C80 14 60 40 44 38C36 62 8 60 0 48C-14 66 -46 58 -52 34Z" fill="#7a4bd6" />
          <path d="M-40 26C-60 0 -34 -40 -8 -30S30 -56 42 -26S54 24 28 24S-10 48 -26 30S-26 -8 4 -8S24 20 6 20" fill="none" stroke="#b18cff" strokeWidth="5" strokeLinecap="round" />
          <circle cx="-20" cy="-14" r="15" fill="#fff" />
          <circle cx="22" cy="-14" r="15" fill="#fff" />
          <g fill="#1d1038">
            {is === 'beaten' ? (
              <path d="M-27 -21l14 14m0 -14l-14 14M15 -21l14 14m0 -14l-14 14" stroke="#1d1038" strokeWidth="5" strokeLinecap="round" />
            ) : (
              <>
                <circle className="w-pupil" cx="-18" cy="-12" r="7" />
                <circle className="w-pupil" cx="20" cy="-12" r="7" />
              </>
            )}
          </g>
          <path d="M-40 -36L-10 -26M42 -36L12 -26" stroke="#1d1038" strokeWidth="7" strokeLinecap="round" />
          {is === 'beaten' ? (
            <path d="M-14 26Q0 12 14 26" fill="none" stroke="#1d1038" strokeWidth="6" strokeLinecap="round" />
          ) : (
            <path className="muddleMouth" d="M-26 12Q0 20 28 12Q22 42 0 42T-26 12Z M-16 15l6 9l6 -8M6 17l6 8l7 -10" fill="#1d1038" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
          )}
        </g>
      </svg>
    </div>
  );
}
