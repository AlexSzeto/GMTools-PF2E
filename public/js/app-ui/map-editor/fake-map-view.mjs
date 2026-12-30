/**
 * A stand-in for the 3D map view (map-view.mjs) in tests, where there is no
 * WebGL: it records what it is asked and maps pixels to squares at 10px per
 * square with square 0, 0 at the top left.
 */
export function fakeMapView() {
  const calls = { setMap: [], ghost: [], pan: [], zoom: [] }
  const view = {
    calls,
    scale: 10,
    setMap: (map, tiles, selection) =>
      calls.setMap.push({ map, tiles, selection }),
    setGhost: (rect, ok) => calls.ghost.push(rect ? { ...rect, ok } : null),
    screenToCell: (px, py) => ({
      x: Math.floor(px / 10),
      y: Math.floor(py / 10),
    }),
    panBy: (dx, dy) => calls.pan.push([dx, dy]),
    zoomAt: (x, y, factor) => calls.zoom.push([x, y, factor]),
    centerOn: () => {},
    resize: () => {},
    dispose: () => {},
  }
  const createView = () => view
  return { view, createView }
}
