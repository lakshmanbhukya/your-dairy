"use client";

export default function DiaryError({ reset }: { reset: () => void }) {
  return <main className="diary-empty" role="alert">
    <h1>Your diary could not be loaded</h1>
    <p>Check your connection and try again.</p>
    <button className="workspace-button primary" onClick={reset}>Try again</button>
  </main>;
}
