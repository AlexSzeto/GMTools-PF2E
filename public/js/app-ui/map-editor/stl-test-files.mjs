/**
 * Small STL files made in code for the map editor's tests, so no tile pack
 * is needed (and none goes in the repo).
 */

/**
 * A binary STL file of the given triangles.
 * @param {number[][][]} triangles - Each three [x, y, z] corners, in mm
 * @returns {ArrayBuffer}
 */
export function binaryStl(triangles) {
  const buffer = new ArrayBuffer(84 + triangles.length * 50)
  const view = new DataView(buffer)
  view.setUint32(80, triangles.length, true)
  triangles.forEach((corners, t) => {
    let at = 84 + t * 50 + 12 // after the normal, left as zeros
    for (const corner of corners) {
      for (const value of corner) {
        view.setFloat32(at, value, true)
        at += 4
      }
    }
  })
  return buffer
}

/** The 12 triangles of a box from the origin, sizes in mm (Z up). */
export function boxTriangles(x, y, z) {
  const p = (i, j, k) => [i * x, j * y, k * z]
  const quads = [
    [p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0)],
    [p(0, 0, 1), p(0, 1, 1), p(1, 1, 1), p(1, 0, 1)],
    [p(0, 0, 0), p(0, 0, 1), p(1, 0, 1), p(1, 0, 0)],
    [p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1)],
    [p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1)],
    [p(1, 0, 0), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0)],
  ]
  return quads.flatMap(([a, b, c, d]) => [
    [a, b, c],
    [a, c, d],
  ])
}

/**
 * A bumpy floor tile: a size × size mm plate whose top is an n × n grid of
 * small squares at slightly different heights, so simplifying has detail to
 * remove. Its sides and bottom close it.
 */
export function bumpyPlateTriangles(size, n) {
  const step = size / n
  const top = (i, j) => [
    i * step,
    j * step,
    5 + 0.2 * Math.sin(i * 1.3) * Math.cos(j * 0.7),
  ]
  const triangles = []
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const a = top(i, j)
      const b = top(i + 1, j)
      const c = top(i + 1, j + 1)
      const d = top(i, j + 1)
      triangles.push([a, b, c], [a, c, d])
    }
  }
  for (let k = 0; k < n; k++) {
    const edges = [
      [top(k, 0), top(k + 1, 0)],
      [top(n, k), top(n, k + 1)],
      [top(k + 1, n), top(k, n)],
      [top(0, k + 1), top(0, k)],
    ]
    for (const [u, v] of edges) {
      const u0 = [u[0], u[1], 0]
      const v0 = [v[0], v[1], 0]
      triangles.push([u0, v0, v], [u0, v, u])
    }
  }
  triangles.push(
    [
      [0, 0, 0],
      [size, size, 0],
      [size, 0, 0],
    ],
    [
      [0, 0, 0],
      [0, size, 0],
      [size, size, 0],
    ],
  )
  return triangles
}
