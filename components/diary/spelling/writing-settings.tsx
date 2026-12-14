import { useState } from "react";
import { enabled, settings, type Preference } from "./preferences";

export function WritingSettings() {
  const [failed, setFailed] = useState(false);
  return (
    <section className="settings-appearance writing-settings" aria-labelledby="writing-title">
      <h2 id="writing-title">Writing assistance</h2>
      <p>Checks US and UK English in entry text on this device. Press Backspace right after a correction to undo it.</p>
      {(Object.keys(settings) as Preference[]).map(key => (
        <label key={key}>
          <input type="checkbox" ref={input => { if (input) input.checked = enabled(key); }}
            onChange={event => {
              try {
                localStorage.setItem("daytrace." + key, String(event.target.checked));
                setFailed(false);
              } catch {
                event.target.checked = enabled(key);
                setFailed(true);
              }
            }} />
          {settings[key]}
        </label>
      ))}
      {failed && <p role="alert">Your browser blocked saving these settings.</p>}
    </section>
  );
}
