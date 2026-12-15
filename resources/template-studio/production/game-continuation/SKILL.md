# Continue a playable board

## Establish the join
Start from the approved opening supplied for this job. Find a stable, sharp frame after the camera settles. Record its exact timestamp, resolution and frame rate. Inspect adjacent frames for scale drift, UI motion, partial touches or newly appearing pieces. Re-select the frame if any of those changes would create a jump.

## Reconstruct the state
1. Save a board map in the job folder. Record board coordinates, cell bounds, occlusion order, blocked slots, piece identifiers, initial state, legal moves, goal and scoring rule.
2. Separate movable pieces, fixed scenery and approved interface layers from the creator's frame. Preserve edge softness, shadows and scale. If a clean board is needed, request or prepare an approved background plate restricted to the covered areas.
3. Composite the starting state and compare it with the handoff at full size before animating. Correct edge halos, seams, line weights, grid offsets and UI placement.

## Simulate before rendering
Implement the selected mechanic as deterministic state transitions in editable code. Enumerate valid inputs from the current state. For each move record the input, before and after states, score change and reason the move is legal. Search for two clear successes, a believable error and a verifiable finish when the brief permits. Replay the sequence from the initial state. Reject an invalid action, impossible reward, duplicate piece, inconsistent count or incorrect score. Never simulate a made-up product payout.

## Animate and deliver
Time the pointer to touch before a piece moves. Track the drag, release, collision and settle with matching material sounds. Keep the opening's ambience continuous across the join. Use approved music and original game sounds. Align success cues to the simulated scoring events.

Inspect the first continuation frame against the opening and review the frame before and after each action. Check masks, legal positions, score continuity, audio transitions, type bounds and the closing action. Recompose the board and controls for each requested ratio while preserving the playable region. Save the simulation, editable timeline and review notes with the job. Export only the requested deliverables to the numbered output paths.
