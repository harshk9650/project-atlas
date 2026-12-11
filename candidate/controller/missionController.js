/**
 * PROJECT ATLAS — Level 1 mission controller (generic, deterministic).
 * Flow: scan -> hover -> fresh re-read -> linear descend -> grasp (retry on slip)
 *       -> lift -> collision-checked graph search -> descend -> release -> retreat.
 * No scenario coordinates are hardcoded; the route comes from checkCollision().
 */
const SPEED = 1.0;          // L2: max legal speedScale (engine cap is 1.0)
const MAX_GRASP_TRIES = 4;
const HOVER = 0.10;      // L2: lower hover (was 0.16) -> less joint travel per approach
const Z_LEVELS = [0.30, 0.45, 0.60, 0.75, 0.90, 1.05];
const RADII = [0.20, 0.28, 0.36, 0.44, 0.52, 0.60, 0.68];

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const normYaw = (y) => { const h = Math.PI / 2; return ((((y + Math.PI / 4) % h) + h) % h) - Math.PI / 4; };

export async function runMission(tools, context = {}) {
  const env = tools.scanEnvironment().data;
  const OBJ = env.destination.targetObjectId || env.objects[0].id;
  const dest = env.destination;
  const log = [];

  const joints = () => tools.getJointPositions().data;
  const tcp = () => tools.getEndEffectorPose().data.position;
  const readObj = () => tools.getObjectPose(OBJ).data;
  const ik = (p, yaw, seed) => {
    const r = tools.solveIK(tools.createTopDownPose(p, yaw), { seedJoints: seed });
    return r.ok ? r.data.joints : null;
  };
  const free = (a, b) => {
    const r = tools.checkCollision({ fromJoints: a, toJoints: b });
    return r.ok && !r.data.colliding;
  };
  const jmove = (j) => {
    const r = tools.moveJoints(j, { speedScale: SPEED });
    if (!r.ok) throw new Error(`moveJoints ${r.code}: ${r.message}`);
  };
  const lmove = (p, yaw) => {
    const r = tools.moveToPose(tools.createTopDownPose(p, yaw), { mode: 'linear', speedScale: SPEED });
    if (!r.ok) throw new Error(`linear ${r.code}: ${r.message}`);
  };

  // Collision-free joint-space route: coarse-to-fine waypoint graph, A* with lazy swept-collision edges.
  const STAGES = [
    { z: Z_LEVELS, r: RADII, aStep: 16 },
  ];
  function search(startJ, startP, goalJ, goalP, yaw, st) {
    const nodes = [{ j: startJ, p: startP }, { j: goalJ, p: goalP }];
    for (const z of st.z) for (const r of st.r) for (let a = -165; a <= 165; a += st.aStep) {
      const t = (a * Math.PI) / 180;
      const p = [r * Math.cos(t), r * Math.sin(t), z];
      const j = ik(p, yaw, startJ);
      if (j) nodes.push({ j, p });
    }
    const n = nodes.length;
    const g = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
    const cache = new Map();
    const edge = (a, b) => {
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      if (!cache.has(k)) cache.set(k, free(nodes[a].j, nodes[b].j));
      return cache.get(k);
    };
    const h = (i) => dist(nodes[i].p, goalP);
    g[0] = 0;
    for (;;) {
      let u = -1;
      for (let i = 0; i < n; i++) if (!done[i] && g[i] < Infinity && (u < 0 || g[i] + h(i) < g[u] + h(u))) u = i;
      if (u < 0 || u === 1) break;
      done[u] = true;
      const cand = [];
      for (let v = 0; v < n; v++) if (!done[v]) cand.push([dist(nodes[u].p, nodes[v].p), v]);
      cand.sort((x, y) => x[0] - y[0]);
      for (const [w, v] of cand.slice(0, 30)) {
        if (g[u] + w >= g[v]) continue;
        if (edge(u, v)) { g[v] = g[u] + w; prev[v] = u; }
      }
      if (!done[1] && g[u] + h(u) < g[1] && edge(u, 1)) { g[1] = g[u] + h(u); prev[1] = u; }
    }
    if (prev[1] < 0) return null;
    const path = [];
    for (let v = 1; v > 0; v = prev[v]) path.unshift(nodes[v].j);
    return shortcut(startJ, path);
  }
  // Greedy shortcutting: jump to the farthest waypoint reachable with a swept-collision-free segment.
  function shortcut(startJ, path) {
    const out = [];
    let cur = startJ, i = 0;
    while (i < path.length) {
      let k = path.length - 1;
      while (k > i && !free(cur, path[k])) k--;
      out.push(path[k]); cur = path[k]; i = k + 1;
    }
    return out;
  }
  function plan(startJ, goalP, yaw) {
    const goalJ = ik(goalP, yaw, startJ);
    if (!goalJ) return null;
    if (free(startJ, goalJ)) return [goalJ];
    const startP = tcp();
    for (const st of STAGES) {
      const path = search(startJ, startP, goalJ, goalP, yaw, st);
      if (path) return path;
    }
    return null;
  }

  function travel(goalP, yaw) {
    const path = plan(joints(), goalP, yaw);
    if (!path) throw new Error(`no collision-free path to ${goalP.map((v) => v.toFixed(3))}`);
    path.forEach(jmove);
  }

  // ---------- pick (with retry) ----------
  let held = false;
  let yaw = 0;
  for (let attempt = 0; attempt < MAX_GRASP_TRIES && !held; attempt++) {
    const o0 = readObj();
    yaw = normYaw(o0.yaw || 0);
    travel([o0.position[0], o0.position[1], o0.position[2] + HOVER], yaw);
    // fresh readings from hover: no added bias; noise is bounded
    let o2 = readObj();
    if (env.sensorModel && env.sensorModel.noiseEnabled) {
      // noisy sensor: average-free refresh at a lower height, then descend on the newest reading
      lmove([o2.position[0], o2.position[1], o2.position[2] + 0.05], yaw);
      o2 = readObj();
    }
    lmove([o2.position[0], o2.position[1], o2.position[2]], yaw);

    const c = tools.closeGripper();
    const g = tools.inspectGripper().data;
    held = c.ok && g.holdingObjectId === OBJ;
    log.push({ attempt, closeCode: c.code, holding: g.holdingObjectId });
    if (!held) {
      tools.openGripper();
      lmove([o2.position[0], o2.position[1], o2.position[2] + HOVER], yaw);
    }
  }
  if (!held) throw new Error('grasp failed after retries');

  // ---------- transfer ----------
  const here = tcp();
  lmove([here[0], here[1], here[2] + HOVER], yaw);
  const dp = dest.position;
  travel([dp[0], dp[1], dp[2] + HOVER], yaw);
  lmove([dp[0], dp[1], dp[2] + 0.004], yaw);
  const rel = tools.openGripper();
  log.push({ release: rel.code });
  const after = tcp();
  lmove([after[0], after[1], dp[2] + HOVER], yaw);

  return { controller: 'graph-search-v2-fast', scenarioId: env.scenarioId, log, missionStatus: tools.getMissionStatus().data };
}

export default runMission;
