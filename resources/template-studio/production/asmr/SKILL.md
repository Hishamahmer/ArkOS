# Tactile game openings

## Design a playable action
Choose one readable mechanic for each supplied concept. Record the starting board, valid action, contact point, expected change, final resting position, material, light and contact sound. Choose textures and tools that communicate the rule even without narration. Create original pieces, board and controls. Do not carry over a reference game's art, name, logos, characters or sound.

## Plan one continuous shot
For a ten-second opening, begin close to a playable piece with part of its neighbors visible. Keep the camera fixed for the first five to six seconds while one physical action completes. Synchronize approach, contact, displacement and settling. Let the tool leave, then rise and pull back smoothly until the board and empty control regions are visible. Reserve the final two seconds for an idle, stable overhead view. Adapt the action and pullback to any specified duration without sacrificing a stable handoff.

Keep every piece in the same world throughout. Preserve relative sizes, material, shadows, scale and the positions of neighboring pieces. Keep the picture edge to edge. Use isolated tactile sounds and quiet room tone. Preserve the start and release of each contact. Add any approved interface labels later as editable overlays.

## Evaluate the actual take
Use clip_audit.py with the take path and --json to inspect temporal changes and the stable tail when the local dependencies are available. Inspect the reported transition frames and the final board. Reject unexplained cuts, board drift, duplicated pieces, disappearing tools, illegible play areas and moving end frames. Inspect the sound against contact times. Record the chosen handoff frame, board dimensions, piece identities and timing in review. A failed or missing take cannot become a finished opening.

## Hand off
Preserve the approved take and its original resolution. Start any continuation from the chosen frame. If no take is provided, generate only with explicit authorization for the connected service and compute. Keep the prompt and measured check results with the numbered job and identify pending generation honestly.
