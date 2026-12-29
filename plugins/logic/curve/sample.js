export function sample(points, time, mode) {
  let i = points.findIndex((p) => p[0] > time);
  if (i < 0) return points.at(-1)[1];
  if (i === 0) return points[0][1];
  const [x, a] = points[i - 1],
    [end, b] = points[i];
  let t = (time - x) / (end - x);
  if (mode === "保持") return a;
  if (mode === "平滑") t = t * t * (3 - 2 * t);
  return a + (b - a) * t;
}
