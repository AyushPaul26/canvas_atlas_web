import { useEffect, useState } from 'react';
import { resetTiming, subscribe, summary } from './timing';

/** Developer panel for the conversation targets. Enable with ?flags=+timingOverlay. Shows measurements only. */
export function TimingPanel() {
  const [rows, setRows] = useState(summary);
  useEffect(() => subscribe(() => setRows(summary())), []);
  const entries = Object.entries(rows);
  return (
    <details className="timing-panel" open>
      <summary>Timing (measured in this tab)</summary>
      {entries.length ? (
        <table>
          <thead>
            <tr>
              <th>Metric</th>
              <th>n</th>
              <th>p50</th>
              <th>p95</th>
              <th>last</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([name, v]) => (
              <tr key={name}>
                <td>{name}</td>
                <td>{v!.n}</td>
                <td>{v!.p50} ms</td>
                <td>{v!.p95} ms</td>
                <td>{v!.last} ms</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>No samples yet.</p>
      )}
      <button type="button" onClick={resetTiming}>
        Reset
      </button>
    </details>
  );
}
