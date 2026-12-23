import styles from "./loading.module.css";

export default function CafeLoading() {
  return (
    <div className={styles.loader} role="status">
      <svg width="114" height="114" viewBox="0 0 120 120" fill="none"
        stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
        <path d="M24 54h63v9a31.5 31.5 0 0 1-63 0zM87 58c26-6 22 23-4 21M16 99q44 9 88 0"/>
        <g className={styles.steam}>
          <path d="M42 43c10-12-9-16 0-27"/>
          <path d="M56 43c12-16-9-19 1-34"/>
          <path d="M70 43c10-12-9-16 0-27"/>
        </g>
      </svg>
      <span>Porunai Café</span>
      <small>Loading the menu…</small>
    </div>
  );
}
