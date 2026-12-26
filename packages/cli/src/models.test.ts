import { expect, it } from 'vitest'
import { modelDiagram } from './models.js'

it('preserves composite keys, decimal types and named foreign keys', () => {
  const doc = modelDiagram(
    'CREATE TABLE orders (item int, region int, price decimal(12, 2), PRIMARY KEY (item,region), CONSTRAINT fk FOREIGN KEY (item,region) REFERENCES items(id,region)); CREATE TABLE items (id int, region int, PRIMARY KEY(id,region));',
    'sql',
  )
  expect(doc.nodes[0]?.columns[0]).toMatchObject({
    primaryKey: true,
    foreignKey: true,
    nullable: false,
  })
  expect(doc.nodes[0]?.columns[2]?.type).toBe('decimal(12, 2)')
  expect(doc.edges.map((e) => [e.fromColumn, e.toColumn, e.cardinality])).toEqual([
    ['item', 'id', '1:1'],
    ['region', 'region', '1:1'],
  ])
})
it('imports Prisma scalar constraints and ignores inverse navigation fields', () => {
  const result = modelDiagram(
    `model User {
 id Int @id
 posts Post[]
}
model Post {
 id Int @id
 owner Int?
 user User? @relation(fields: [owner], references: [id])
 @@index([owner])
}`,
    'prisma',
  )
  expect(result.nodes[0]?.columns).toHaveLength(1)
  expect(result.nodes[1]?.columns[1]).toMatchObject({
    nullable: true,
    index: true,
    foreignKey: true,
  })
  expect(result.edges[0]).toMatchObject({ toOptional: true, cardinality: 'N:1' })
})
it('rejects unsupported statements, unresolved keys and incomplete relations', () => {
  expect(() => modelDiagram('DROP TABLE users;', 'sql')).toThrow()
  expect(() => modelDiagram('CREATE TABLE a (id int REFERENCES b(id));', 'sql')).toThrow(
    /Unknown referenced/,
  )
  expect(() =>
    modelDiagram('model A { id Int @id } model B { a A @relation(fields: [aId]) }', 'prisma'),
  ).toThrow(/Incomplete/)
})
