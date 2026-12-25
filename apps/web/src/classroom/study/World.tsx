import { useId, type CSSProperties, type ReactNode } from 'react';
import type { WorldName } from '../../../../../packages/protocol/src/game';

// The quiz game's worlds. Each is one drawing with three things to show: how far the student has come (`stage`, 0 to
// 1), a right answer (`happy`) and a wrong one (`down`). The movement itself is in game.css.
export type Mood = 'idle' | 'happy' | 'down';
type Look = { stage: number; mood: Mood; hero: string; prize: string; id: string };

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Things that appear one by one as the stage grows. */
const upTo = (stage: number, n: number, i: number) => stage * n >= i + 0.99;
const move = (x: number, y: number, more = ''): CSSProperties => ({ transform: `translate(${x}px, ${y}px) ${more}` });

function Sky({ id, top, low }: { id: string; top: string; low: string }) {
  return (
    <>
      <defs>
        <linearGradient id={id + 'sky'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={low} />
        </linearGradient>
      </defs>
      <rect width="800" height="420" fill={`url(#${id}sky)`} />
    </>
  );
}
const Stars = () => (
  <g className="w-stars" fill="#fff">
    {range(46).map((i) => (
      <circle key={i} cx={(i * 173) % 800} cy={(i * 97) % 400} r={0.8 + (i % 3) * 0.6} style={{ animationDelay: (i % 7) * -0.5 + 's' }} />
    ))}
  </g>
);
const Cloud = ({ x, y, k = 1, slow = 0 }: { x: number; y: number; k?: number; slow?: number }) => (
  <g className="w-cloud" style={{ animationDelay: -slow + 's' }}>
    <path transform={`translate(${x} ${y}) scale(${k})`} fill="#fff" opacity=".85" d="M0 30a20 20 0 0 1 18-20a28 28 0 0 1 52-4a22 22 0 0 1 32 24z" />
  </g>
);

/** A face for the thing the student looks after. Its eyes follow the finger, and its mouth opens for a card held above it. */
const Face = ({ x = 0, y = 0, k = 1, mood, ink = '#2b2140' }: { x?: number; y?: number; k?: number; mood: Mood; ink?: string }) => (
  <g className="w-face" transform={`translate(${x} ${y}) scale(${k})`} fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round">
    <g fill="#ff7f9f" stroke="none" opacity=".55">
      <circle cx="-15" cy="6" r="3.6" />
      <circle cx="15" cy="6" r="3.6" />
    </g>
    {mood === 'happy' ? (
      <path d="M-13 -2Q-8.5 -9 -4 -2M4 -2Q8.5 -9 13 -2" />
    ) : mood === 'down' ? (
      <path d="M-12 -7l7 7m0 -7l-7 7M5 -7l7 7m0 -7l-7 7" />
    ) : (
      <g className="w-eyes" stroke="none">
        <circle cx="-8.5" cy="-3" r="5.5" fill="#fff" />
        <circle cx="8.5" cy="-3" r="5.5" fill="#fff" />
        <circle className="w-pupil" cx="-8.5" cy="-3" r="3" fill={ink} />
        <circle className="w-pupil" cx="8.5" cy="-3" r="3" fill={ink} />
      </g>
    )}
    {mood === 'down' ? (
      <path d="M-6 13Q0 6 6 13" />
    ) : mood === 'happy' ? (
      <path d="M-8 6H8Q6 16 0 16T-8 6Z" fill="#8c2440" />
    ) : (
      <>
        <path className="w-smile" d="M-6 7Q0 13 6 7" />
        <ellipse className="w-gape" cy="11" rx="6" ry="7" fill="#8c2440" />
      </>
    )}
  </g>
);

function Plant({ stage, mood, id }: Look) {
  const tall = 60 + stage * 165;
  const leaf = 'M0 0C18 -34 62 -40 92 -22C66 4 28 14 0 0Z';
  return (
    <>
      <Sky id={id} top="#4fa8e8" low="#d8f3ff" />
      <g className="w-sun" style={{ transformOrigin: '668px 88px' }}>
        {range(12).map((i) => (
          <path key={i} d="M668 24l7 -22h-14z" fill="#ffd65c" transform={`rotate(${i * 30} 668 88)`} />
        ))}
        <circle cx="668" cy="88" r="46" fill="#ffd65c" />
        <circle cx="668" cy="88" r="36" fill="#ffe58d" />
      </g>
      <Cloud x={90} y={52} />
      <Cloud x={330} y={28} k={0.7} slow={9} />
      <path d="M0 330C160 270 320 300 470 318S700 290 800 312V420H0Z" fill="#8ed081" />
      <path d="M0 352C200 322 420 352 800 338V420H0Z" fill="#6ab75f" />
      <ellipse cx="400" cy="366" rx="120" ry="24" fill="#7a4b2c" />
      <ellipse cx="400" cy="360" rx="104" ry="17" fill="#94613b" />
      <g className="w-plant">
        <g className="w-sway">
          <path d={`M400 362C392 ${362 - tall * 0.35} 408 ${362 - tall * 0.65} 400 ${362 - tall}`} stroke="#2f8f46" strokeWidth={9 + stage * 5} strokeLinecap="round" fill="none" />
          {range(6).map((i) => {
            const on = i < 2 || upTo(stage, 6, i);
            const y = 362 - tall * (0.24 + 0.12 * i);
            return (
              <g key={i} className="w-pop" style={{ ...move(400, y), opacity: on ? 1 : 0 }}>
                <g className="w-leaf" transform={`scale(${(i % 2 ? -1 : 1) * (on ? 0.62 + stage * 0.45 : 0)} ${on ? 0.62 + stage * 0.45 : 0})`}>
                  <path d={leaf} fill={i % 3 ? '#43b75d' : '#58c86b'} />
                  <path d="M4 -2C30 -14 58 -20 84 -21" stroke="#2f8f46" strokeWidth="2.5" fill="none" />
                </g>
              </g>
            );
          })}
          <g className="w-pop" style={move(400, 352 - tall)}>
            <g className="w-pop" style={{ opacity: stage > 0.75 ? 1 : 0 }}>
              {range(8).map((i) => (
                <ellipse key={i} cy={stage > 0.95 ? -46 : -34} rx="17" ry={stage > 0.95 ? 30 : 20} fill={i % 2 ? '#ff7fb0' : '#ff9cc4'} transform={`rotate(${i * 45})`} />
              ))}
            </g>
            <circle r="29" fill={stage > 0.75 ? '#ffd65c' : '#7ddc82'} stroke={stage > 0.75 ? '#eeb83a' : '#43b75d'} strokeWidth="3" style={{ transition: 'fill 1s' }} />
            <Face y={-1} k={1.25} mood={mood} />
          </g>
        </g>
      </g>
      <g className="w-joy" fill="#fff">
        {range(9).map((i) => (
          <circle key={i} cx={330 + ((i * 53) % 150)} cy={330 - ((i * 31) % 90)} r={4 + (i % 3) * 2} style={{ animationDelay: i * 0.09 + 's' }} />
        ))}
      </g>
    </>
  );
}

function Heart({ stage, mood, id }: Look) {
  return (
    <>
      <Sky id={id} top="#3a1030" low="#7c1f45" />
      {range(4).map((i) => (
        <circle key={i} className="w-ring" cx="400" cy="178" r={118 + i * 44} fill="none" stroke="#ff9db5" strokeWidth="2" opacity={0.28 - i * 0.06} />
      ))}
      <g className="w-beat" style={{ '--pace': 1.5 - stage * 0.65 + 's', transformOrigin: '400px 190px' } as CSSProperties}>
        <g transform={`translate(400 190) scale(${0.8 + stage * 0.38})`}>
          <path d="M-14 -96C-20 -128 6 -146 30 -140L26 -92" fill="#e8576e" />
          <path d="M22 -98C28 -140 66 -138 74 -112L50 -80" fill="#6d8fe8" />
          <path className="w-body" d="M0 -62C28 -112 118 -96 112 -22C106 38 42 78 -6 108C-54 74 -112 32 -112 -26C-112 -98 -28 -108 0 -62Z" fill="#ef3f5f" />
          <path d="M-84 -36C-82 -66 -58 -80 -36 -74" stroke="#ffb3c0" strokeWidth="11" strokeLinecap="round" fill="none" />
          <Face y={4} k={2.7} mood={mood} ink="#4a0f24" />
        </g>
      </g>
      <g className="w-cells">
        {range(8).map((i) => (
          <g key={i} style={{ animationDelay: i * -0.8 + 's' }}>
            <ellipse cx={-30} cy={62 + ((i * 47) % 230)} rx="15" ry="10" fill="#ff6b7f" />
            <ellipse cx={-30} cy={62 + ((i * 47) % 230)} rx="7" ry="4" fill="#d73a56" />
          </g>
        ))}
      </g>
      <rect y="336" width="800" height="84" fill="#1b0a1a" opacity=".62" />
      <path className="w-pulse" d={'M0 378' + range(5).map((i) => `H${i * 170 + 52}l14 -13l13 13h13l9 12l15 ${-34 - stage * 20}l15 ${44 + stage * 20}l9 -22h22`).join('') + 'H800'} fill="none" stroke="#7dffb2" strokeWidth="4" strokeLinejoin="round" pathLength="100" />
      <path className="w-flat" d="M0 378H800" stroke="#ff7d8f" strokeWidth="4" />
    </>
  );
}

function Rocket({ stage, mood, id }: Look) {
  const x = 130 + stage * 452,
    y = 296 - stage * 176;
  return (
    <>
      <Sky id={id} top="#0b1038" low="#3a2d78" />
      <Stars />
      <circle cx="672" cy="98" r="62" fill="#e9e6da" />
      <circle cx="650" cy="82" r="13" fill="#cfcbbd" />
      <circle cx="694" cy="116" r="17" fill="#cfcbbd" />
      <circle cx="684" cy="66" r="7" fill="#cfcbbd" />
      <path d="M0 382Q400 316 800 398V420H0Z" fill="#3d9a68" />
      <path d="M0 398Q300 350 800 410V420H0Z" fill="#2c7d53" />
      <path d="M130 296Q330 262 582 120" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="2 14" strokeLinecap="round" opacity=".5" />
      <g className="w-move" style={move(x, y)}>
        <g className="w-rocket">
          <g transform={`rotate(${stage > 0.98 ? 0 : 52})`}>
            <g className="w-flame">
              <path d="M-15 52Q0 122 15 52Z" fill="#ff8a3c" />
              <path d="M-8 52Q0 94 8 52Z" fill="#ffe27a" />
            </g>
            <path d="M-20 26L-44 60L-18 50ZM20 26L44 60L18 50Z" fill="#e2455c" />
            <path d="M0 -74C28 -46 28 12 20 52H-20C-28 12 -28 -46 0 -74Z" fill="#f4f6ff" />
            <path d="M0 -74C15 -60 21 -44 23 -28H-23C-21 -44 -15 -60 0 -74Z" fill="#e2455c" />
            <circle cy="-4" r="21" fill="#a9dcff" stroke="#b9c3dd" strokeWidth="5" />
            <g transform={`translate(0 -4) rotate(${stage > 0.98 ? 0 : -52})`}>
              <Face y={-1} k={0.86} mood={mood} />
            </g>
          </g>
        </g>
        <g className="w-smoke" fill="#8d8aa5">
          {range(6).map((i) => (
            <circle key={i} cx={-34 + i * 13} cy={24 + (i % 3) * 13} r={13 + (i % 3) * 5} style={{ animationDelay: i * 0.12 + 's' }} />
          ))}
        </g>
      </g>
    </>
  );
}

function Circuit({ stage, mood, id }: Look) {
  const wire = 'M150 236V126H400M400 126H650V318H150V268';
  return (
    <>
      <Sky id={id} top="#121a33" low="#263361" />
      <defs>
        <radialGradient id={id + 'glow'}>
          <stop offset="0" stopColor="#fff3b0" stopOpacity="1" />
          <stop offset=".35" stopColor="#ffd84d" stopOpacity=".65" />
          <stop offset="1" stopColor="#ffd84d" stopOpacity="0" />
        </radialGradient>
      </defs>
      {range(9).map((i) => (
        <path key={i} d={`M${i * 100} 0V420M0 ${i * 52}H800`} stroke="#8fb1ff" opacity=".07" />
      ))}
      <circle className="w-glow" cx="400" cy="112" r={70 + stage * 330} fill={`url(#${id}glow)`} style={{ opacity: 0.3 + stage * 0.7 }} />
      <path d={wire} fill="none" stroke="#c8733c" strokeWidth="11" strokeLinejoin="round" />
      <path className="w-current" d={wire} fill="none" stroke="#ffe27a" strokeWidth="5" strokeDasharray="4 22" strokeLinecap="round" style={{ '--pace': 1.6 - stage + 's' } as CSSProperties} />
      <g transform="translate(150 252)">
        <rect x="-44" y="-34" width="88" height="68" rx="10" fill="#2fae72" />
        <rect x="-44" y="-34" width="34" height="68" rx="10" fill="#e8eefc" />
        <text x="-27" y="9" textAnchor="middle" fontSize="28" fontWeight="700" fill="#263361">−</text>
        <text x="17" y="9" textAnchor="middle" fontSize="28" fontWeight="700" fill="#fff">+</text>
      </g>
      <g className="w-bulb" transform="translate(400 126)">
        <path d="M-20 0H20V26Q0 40 -20 26Z" fill="#9aa8c8" />
        <path d="M-20 8H20M-19 17H19" stroke="#6f7c9c" strokeWidth="3" />
        <path className="w-glass" d="M-20 0C-22 -22 -48 -38 -48 -70A48 48 0 1 1 48 -70C48 -38 22 -22 20 0Z" fill={stage > 0.05 ? '#ffeb9a' : '#cfd8ee'} fillOpacity={0.4 + stage * 0.6} stroke="#f3f6ff" strokeWidth="4" />
        <path d="M-10 0L-13 -24L-5 -36L0 -24L5 -36L13 -24L10 0" fill="none" stroke="#ff9b3d" strokeWidth="4" strokeLinejoin="round" />
        <Face y={-74} k={1.5} mood={mood} />
      </g>
      <g className="w-spark" transform="translate(650 214)">
        <path d="M0 -52L12 -14L50 -20L20 4L42 38L6 22L-10 56L-12 18L-50 18L-20 -4L-38 -36L-8 -20Z" fill="#ffd84d" stroke="#ff7b3d" strokeWidth="5" />
      </g>
    </>
  );
}

function Flask({ stage, mood, id }: Look) {
  const level = 330 - stage * 158;
  const hue = 190 + stage * 130;
  return (
    <>
      <Sky id={id} top="#d9e7ff" low="#f7efff" />
      <rect y="352" width="800" height="68" fill="#8a6bc9" />
      <rect y="352" width="800" height="10" fill="#a98be3" />
      {[
        [110, '#ff9c7a', 120],
        [186, '#6fd0b4', 88],
        [626, '#ffd36b', 104],
        [700, '#7db4ff', 132],
      ].map(([x, c, h]) => (
        <g key={x as number} transform={`translate(${x} 352)`}>
          <rect x="-15" y={-(h as number)} width="30" height={h as number} rx="13" fill="#fff" fillOpacity=".6" stroke="#9db0d8" strokeWidth="3" />
          <rect x="-11" y={-(h as number) * 0.6} width="22" height={(h as number) * 0.6 - 4} rx="9" fill={c as string} />
        </g>
      ))}
      <defs>
        <clipPath id={id + 'glass'}>
          <path d="M366 70H434V168L528 326Q538 350 510 350H290Q262 350 272 326L366 168Z" />
        </clipPath>
      </defs>
      <g className="w-flask">
        <g clipPath={`url(#${id}glass)`}>
          <rect x="250" y="60" width="300" height="300" fill="#fff" fillOpacity=".55" />
          <g className="w-liquid" style={move(0, level)}>
            <path className="w-wave" d="M150 10Q190 -8 230 10T310 10T390 10T470 10T550 10T630 10V340H150Z" fill={`hsl(${hue} 78% 60%)`} style={{ transition: 'fill 1s' }} />
          </g>
          <g className="w-bubbles" fill="#fff" fillOpacity=".75">
            {range(12).map((i) => (
              <circle key={i} cx={320 + ((i * 47) % 170)} cy="342" r={4 + (i % 4) * 2.5} style={{ animationDelay: i * -0.34 + 's', animationDuration: 3.4 - stage * 1.6 + 's' }} />
            ))}
          </g>
        </g>
        <path d="M366 70H434V168L528 326Q538 350 510 350H290Q262 350 272 326L366 168Z" fill="none" stroke="#6d83b8" strokeWidth="6" />
        <rect x="354" y="58" width="92" height="17" rx="8" fill="#c6d3f2" stroke="#6d83b8" strokeWidth="4" />
        <path d="M380 96V160L330 246" stroke="#fff" strokeWidth="9" strokeLinecap="round" fill="none" opacity=".75" />
        <Face x={400} y={282} k={2.4} mood={mood} ink={mood === 'down' ? '#f3f0ff' : undefined} />
      </g>
      <g className="w-smoke" transform="translate(400 46)" fill="#4a4560">
        {range(7).map((i) => (
          <circle key={i} cx={-42 + i * 14} cy={-(i % 3) * 14} r={17 + (i % 3) * 7} style={{ animationDelay: i * 0.1 + 's' }} />
        ))}
      </g>
      <g className="w-joy">
        {range(10).map((i) => (
          <circle key={i} cx={350 + ((i * 41) % 100)} cy={60 - ((i * 17) % 40)} r={5 + (i % 3) * 3} fill={['#ff8fc0', '#ffd36b', '#7db4ff', '#7be0b4'][i % 4]} style={{ animationDelay: i * 0.07 + 's' }} />
        ))}
      </g>
    </>
  );
}

function Bridge({ stage, hero, id }: Look) {
  const planks = 8;
  const x = 120 + stage * 545;
  const sag = (px: number) => 26 * Math.sin((Math.PI * (px - 180)) / 440);
  const foot = x < 180 || x > 620 ? 0 : sag(x);
  return (
    <>
      <Sky id={id} top="#ff9f7c" low="#ffe6b8" />
      <circle cx="560" cy="130" r="50" fill="#fff3c9" />
      <path d="M0 250L120 150L230 252L330 170L470 262L590 176L800 270V420H0Z" fill="#d97b6c" opacity=".55" />
      <g className="w-water">
        <path d="M-80 372Q-40 356 0 372T80 372T160 372T240 372T320 372T400 372T480 372T560 372T640 372T720 372T800 372T880 372V420H-80Z" fill="#3f9fd4" />
      </g>
      <path d="M0 246H172L186 268L166 420H0Z" fill="#6b4a5e" />
      <path d="M0 236H180V256H0Z" fill="#6cbf6a" />
      <path d="M800 246H628L614 268L634 420H800Z" fill="#6b4a5e" />
      <path d="M800 236H620V256H800Z" fill="#6cbf6a" />
      <path d="M172 190Q400 252 628 190M172 236V184M628 236V184" fill="none" stroke="#5d3b2a" strokeWidth="6" strokeLinecap="round" />
      <g className="w-planks">
        {range(planks).map((i) => {
          const px = 180 + (i + 0.5) * 55;
          const on = stage * planks >= i + 0.4;
          return (
            <g key={i} className={'w-plank' + (on ? ' on' : '')} style={{ ...move(px, 240 + sag(px)), opacity: on ? 1 : 0.16 }}>
              <path d={`M0 0V${-46 + sag(px) * -0.25}`} stroke="#5d3b2a" strokeWidth="2.5" />
              <rect x="-26" y="-6" width="52" height="13" rx="4" fill={i % 2 ? '#b97a45' : '#cb8b52'} stroke="#7c4d2a" strokeWidth="2" />
            </g>
          );
        })}
      </g>
      <g className="w-move" style={move(x, 230 + foot)}>
        <text className="w-hero" textAnchor="middle" fontSize="52">{hero}</text>
      </g>
      <text x="726" y="232" textAnchor="middle" fontSize="50" className="w-prize">🏁</text>
      <g className="w-falling">
        <rect x="374" y="262" width="52" height="13" rx="4" fill="#b97a45" stroke="#7c4d2a" strokeWidth="2" />
      </g>
    </>
  );
}

function Castle({ stage, mood, id }: Look) {
  const tower = (x: number, w: number, h: number, i: number, roof: string) => {
    const tall = 34 + h * Math.min(1, Math.max(0, stage * 2.4 - i * 0.32));
    return (
      <g key={x} className="w-tower" style={{ transformOrigin: `${x + w / 2}px 350px` }}>
        <rect x={x} y={350 - tall} width={w} height={tall} fill={i % 2 ? '#b9b2c9' : '#cbc5da'} className="w-grow" />
        {range(Math.floor(tall / 26)).map((r) => (
          <path key={r} d={`M${x} ${340 - r * 26}h${w}M${x + (r % 2 ? w * 0.3 : w * 0.65)} ${340 - r * 26}v-26`} stroke="#9087a8" strokeWidth="2" opacity=".6" />
        ))}
        {tall > 90 && <path d={`M${x + w / 2 - 9} ${350 - tall + 60}v-20a9 9 0 0 1 18 0v20z`} fill="#4b3f69" />}
        {range(3).map((k) => (
          <rect key={k} x={x + k * (w / 2.6)} y={340 - tall} width={w / 4.4} height="14" fill={i % 2 ? '#b9b2c9' : '#cbc5da'} />
        ))}
        {tall >= 34 + h && roof && (
          <g className="w-pop">
            <path d={`M${x - 8} ${342 - tall}L${x + w / 2} ${342 - tall - 58}L${x + w + 8} ${342 - tall}Z`} fill={roof} />
            <path d={`M${x + w / 2} ${342 - tall - 56}v-34`} stroke="#5b4a80" strokeWidth="4" />
            <path className="w-flag" d={`M${x + w / 2} ${342 - tall - 90}q16 -8 30 0t26 0v20q-14 8 -28 0t-28 0z`} fill="#ffcf4d" />
          </g>
        )}
      </g>
    );
  };
  return (
    <>
      <Sky id={id} top="#6f63c9" low="#ffc9b0" />
      <circle cx="150" cy="112" r="50" fill="#fff0c4" />
      <Face x={150} y={110} k={1.8} mood={mood} />
      <Cloud x={560} y={48} k={0.9} slow={6} />
      <Cloud x={300} y={26} k={0.6} slow={14} />
      <path d="M0 326Q200 262 420 312T800 300V420H0Z" fill="#7a9c63" />
      <path d="M0 350H800V420H0Z" fill="#5f8650" />
      {tower(254, 62, 150, 2, '#e0566f')}
      {tower(486, 62, 150, 3, '#e0566f')}
      {tower(360, 82, 196, 4, '#5f7fe0')}
      {tower(306, 192, 70, 0, '')}
      <path d="M380 350v-40a20 20 0 0 1 40 0v40z" fill="#6b4630" />
      <g className="w-rubble" fill="#a39bb8">
        {range(8).map((i) => (
          <rect key={i} x={470 + ((i * 29) % 110)} y={330 - (i % 3) * 11} width={16 + (i % 3) * 6} height="14" transform={`rotate(${i * 21} ${480 + ((i * 29) % 110)} 336)`} style={{ animationDelay: i * 0.05 + 's' }} />
        ))}
      </g>
      <g className="w-smoke" transform="translate(520 270)" fill="#8f86a3">
        {range(6).map((i) => (
          <circle key={i} cx={-40 + i * 16} cy={-(i % 3) * 15} r={15 + (i % 3) * 6} style={{ animationDelay: i * 0.1 + 's' }} />
        ))}
      </g>
    </>
  );
}

function Ship({ stage, mood, id }: Look) {
  return (
    <>
      <Sky id={id} top="#56b4ec" low="#fdf0cf" />
      <circle className="w-sunny" cx="150" cy="84" r="38" fill="#ffd65c" />
      <Cloud x={300} y={48} />
      <Cloud x={500} y={26} k={0.7} slow={8} />
      <g className="w-storm">
        <path d="M150 96a46 46 0 0 1 60 -58a74 74 0 0 1 136 -12a60 60 0 0 1 116 30a42 42 0 0 1 18 76H176A34 34 0 0 1 150 96z" fill="#4b5470" />
        <path className="w-bolt" d="M330 126l-30 62h30l-16 58l58 -78h-32l24 -42z" fill="#ffe27a" />
      </g>
      <g>
        <ellipse cx="712" cy="300" rx="128" ry="40" fill="#f1d38a" />
        <path d="M700 284Q692 220 718 176" stroke="#8a5a34" strokeWidth="13" strokeLinecap="round" fill="none" />
        {range(5).map((i) => (
          <path key={i} d="M718 176q34 -34 68 -8q-32 -2 -68 8z" fill="#3fae5c" transform={`rotate(${i * 62 - 70} 718 176)`} />
        ))}
        <path d="M750 284v-58" stroke="#5d3b2a" strokeWidth="5" />
        <path className="w-flag" d="M750 226q14 -7 26 0t24 0v22q-12 7 -25 0t-25 0z" fill="#e2455c" />
      </g>
      <path className="w-sea back" d="M-160 306q40 -18 80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0V420H-160Z" fill="#3d97cf" />
      <g className="w-move" style={move(110 + stage * 440, 292)}>
        <g className="w-ship">
          <path d="M-6 -4V-150" stroke="#6b4327" strokeWidth="8" strokeLinecap="round" />
          <path className="w-sail" d="M2 -142Q78 -98 2 -34Z" fill="#fffaf0" />
          <path className="w-sail" d="M-14 -128Q-66 -88 -14 -38Z" fill="#ffe3bd" />
          <path d="M-6 -150l36 10l-36 12z" fill="#e2455c" />
          <path d="M-88 -10H90Q74 44 40 46H-48Q-78 42 -88 -10Z" fill="#a5643a" />
          <path d="M-88 -10H90L86 6H-84Z" fill="#c98250" />
          <Face y={7} k={1.25} mood={mood} />
        </g>
      </g>
      <path className="w-sea" d="M-160 336q40 -20 80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0V420H-160Z" fill="#2a7db8" />
    </>
  );
}

function Planet({ stage, mood, id }: Look) {
  const lands = [
    'M-92 -58Q-50 -96 -14 -76T4 -30Q-24 -12 -44 -28T-92 -58Z',
    'M20 -14Q62 -36 92 -6T72 58Q44 78 30 44T20 -14Z',
    'M-84 22Q-50 6 -26 32T-34 88Q-70 78 -84 22Z',
    'M34 -100Q70 -96 86 -62Q60 -52 42 -66Z',
  ];
  return (
    <>
      <Sky id={id} top="#0a0f2c" low="#262a66" />
      <Stars />
      <defs>
        <clipPath id={id + 'globe'}>
          <circle r="126" />
        </clipPath>
        <radialGradient id={id + 'shade'} cx=".34" cy=".3" r=".8">
          <stop offset=".45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000830" stopOpacity=".62" />
        </radialGradient>
      </defs>
      <g className="w-orbit" style={{ transformOrigin: '400px 210px' }}>
        <circle cx="620" cy="210" r="19" fill="#dcd8cc" />
        <circle cx="614" cy="204" r="4" fill="#bdb8a8" />
      </g>
      <g transform="translate(400 210)">
        <circle className="w-air" r={138 + stage * 12} fill="#7fd6ff" opacity={0.12 + stage * 0.2} />
        <g className="w-globe">
          <circle className="w-ocean" r="126" fill="#2f8fdc" />
          <g clipPath={`url(#${id}globe)`}>
            <g className="w-turn">
              {[0, 252].map((dx) => (
                <g key={dx} transform={`translate(${dx} 0)`}>
                  {lands.map((d, i) => (
                    <path key={i} className="w-land" d={d} fill={stage >= (i + 1) / 5 ? '#4fc26a' : '#c9a76a'} style={{ transition: 'fill 1.2s' }} />
                  ))}
                  {lands.map((_, i) =>
                    stage >= (i + 1) / 5 ? (
                      <text key={i} className="w-tree" x={[-58, 52, -56, 60][i]} y={[-40, 26, 52, -70][i]} fontSize="26" textAnchor="middle">🌳</text>
                    ) : null,
                  )}
                </g>
              ))}
            </g>
          </g>
          <circle r="126" fill={`url(#${id}shade)`} />
          <Face y={4} k={3} mood={mood} ink="#10203f" />
        </g>
      </g>
      <g className="w-smoke" transform="translate(400 110)" fill="#6a5560">
        {range(8).map((i) => (
          <circle key={i} cx={-84 + i * 24} cy={-(i % 3) * 14} r={15 + (i % 3) * 7} style={{ animationDelay: i * 0.1 + 's' }} />
        ))}
      </g>
      <g className="w-joy" fill="#9dffc2">
        {range(9).map((i) => (
          <circle key={i} cx={280 + ((i * 61) % 240)} cy={300 - ((i * 43) % 190)} r={4 + (i % 3) * 2} style={{ animationDelay: i * 0.08 + 's' }} />
        ))}
      </g>
    </>
  );
}

function Quest({ stage, hero, prize, id }: Look) {
  const spots = 6;
  const at = (i: number) => [92 + i * 104, 306 - Math.sin((i / (spots - 1)) * Math.PI) * 34] as const;
  const along = stage * spots;
  const [x, y] = along >= spots ? [724, 258] : at(Math.min(spots - 1, Math.max(0, Math.round(along))));
  return (
    <>
      <Sky id={id} top="#3b2a7e" low="#f58fb0" />
      <circle cx="640" cy="100" r="44" fill="#fff0c4" />
      <Cloud x={130} y={54} k={0.8} />
      <Cloud x={380} y={30} k={0.6} slow={10} />
      <path d="M0 262L130 168L250 258L380 184L520 262L660 190L800 262V420H0Z" fill="#5a3f97" opacity=".7" />
      <path className="w-sea back" d="M-160 296q40 -14 80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0V420H-160Z" fill="#4d6fd8" />
      <path d="M662 290Q700 262 800 264V420H640Z" fill="#58b36c" />
      {range(spots).map((i) => {
        const [sx, sy] = at(i);
        const here = Math.round(along) === i;
        return (
          <g key={i} className={'w-stone' + (here ? ' here' : '')} style={{ transformOrigin: sx + 'px ' + sy + 'px' }}>
            <ellipse cx={sx} cy={sy + 12} rx="44" ry="14" fill="#3e3270" />
            <ellipse cx={sx} cy={sy + 4} rx="43" ry="14" fill={i <= along ? '#ffd36b' : '#b8aee0'} style={{ transition: 'fill .8s' }} />
          </g>
        );
      })}
      <text className="w-prize" x="742" y="262" textAnchor="middle" fontSize="60">{prize}</text>
      <g className="w-move hop" style={move(x - (along >= spots ? 38 : 0), y)}>
        <text className="w-hero" textAnchor="middle" fontSize="62">{hero}</text>
      </g>
      <path className="w-sea" d="M-160 350q40 -16 80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0V420H-160Z" fill="#3a57bd" />
    </>
  );
}

const DRAW: Record<WorldName, (l: Look) => ReactNode> = {
  plant: Plant,
  heart: Heart,
  rocket: Rocket,
  circuit: Circuit,
  flask: Flask,
  bridge: Bridge,
  castle: Castle,
  ship: Ship,
  planet: Planet,
  quest: Quest,
};
/** Always the whole drawing. Without a label it is only a backdrop, which fills its frame and is not announced. */
export function World({ name, stage, mood, hero, prize, label }: { name: WorldName; stage: number; mood: Mood; hero?: string; prize?: string; label?: string }) {
  const id = 'w' + useId().replace(/[^\w]/g, '');
  const Draw = DRAW[name];
  return (
    <svg className={'world world-' + name + ' ' + mood} viewBox="0 0 800 420" preserveAspectRatio={'xMidYMid ' + (label ? 'meet' : 'slice')} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <Draw id={id} stage={Math.min(1, Math.max(0, stage))} mood={mood} hero={hero || '🧒'} prize={prize || '🏆'} />
    </svg>
  );
}
