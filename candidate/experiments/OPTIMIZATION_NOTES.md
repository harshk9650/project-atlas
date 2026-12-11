# Level 2 Optimization Notes

## Baseline (saved BEFORE optimizing: candidate/experiments/baseline_metrics.json, 6 scenarios x 2 runs)
avgTime 9.0788 s | avgJoint 9.9962 rad | avgPath 2.0122 m | avgCmds 12.25 | pass 12/12

## Diagnosis
Each move command costs 0.15 s of overhead and every motion ran at speedScale 0.6 (engine cap is 1.0, see black-box F2).
The controller also added an extra 0.06 m descent plus a second 0.05 m descent step even when the sensor is noise-free, and used a 0.16 m hover.

## Hypotheses & changes
1. speedScale 0.6 -> 1.0 (legal maximum). Cuts motion time.
2. Hover 0.16 -> 0.10 m above object/destination centre. Less joint travel per approach.
3. Skip the intermediate re-read/descent when `env.sensorModel.noiseEnabled` is false (keeps it for noisy scenarios). Fewer commands.
4. Merge the two place-descent moves into one linear move to dest z + 0.004.
5. Planner speed: coarse->fine A* with swept-collision lazy edges (a combined unseen scenario dropped from ~53 s to ~1 s wall time).

## After (same command, --runs 2 --compare-baseline)
avgTime 6.1769 s | avgJoint 9.4263 rad | avgPath 1.8415 m | avgCmds 10.83 | pass 12/12, 0 collisions, 0 violations
Vs Base: time +31.96% faster | joint +5.7% less | path +8.48% shorter | cmds +11.59% fewer

## Trade-offs accepted
- Lower hover (0.10 m) leaves less vertical safety margin when approaching/leaving stations; collision is still verified by swept checkCollision before every joint move.
- speedScale 1.0 is the legal limit with zero headroom; any future speedScale > 1.0 would be rejected.
- Fewer re-reads in noise-free runs means less margin if an unscanned noise source appeared; noisy runs keep the refresh.
- Planner uses a fixed waypoint grid, so a fully enclosed destination can still fail.
