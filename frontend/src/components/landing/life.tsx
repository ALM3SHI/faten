import css from "./life.module.css";

/** The sky of the road: clouds, and some birds that cross it once. */
export function Life() {
  return (
    <div className={css.life} aria-hidden>
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 240 90" className={css.cloud}>
          <path d="M26 74c-16 0-24-9-24-19 0-11 9-18 20-18 2-14 14-23 29-23 11 0 20 5 25 13C82 13 97 3 116 3c22 0 39 13 43 32 5-4 11-6 18-6 14 0 25 9 26 21 20-1 35 7 35 14 0 6-8 10-19 10Z" />
        </svg>
      ))}
      <div className={css.birds}>
        {[[10, 26, 1], [34, 14, 0.85], [58, 24, 0.95], [82, 10, 0.75], [102, 22, 0.7]].map(([x, y, s], i) => (
          // a picture each: a wing that beats inside one large picture would have the page drawn again for every beat
          <svg key={x} viewBox="-9 -5 18 7" className={css.bird} style={{ left: `${((x - 9 * s) / 120) * 100}%`, top: `${((y - 5 * s) / 50) * 100}%`, width: `${((18 * s) / 120) * 100}%`, animationDelay: `${i * -0.17}s` }}>
            <path d="M-8 0Q-4-6 0 0Q4-6 8 0" />
          </svg>
        ))}
      </div>
    </div>
  );
}
