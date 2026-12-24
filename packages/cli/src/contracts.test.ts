import { expect, it } from 'vitest'
import { contractDiagram } from './contracts.js'

const ref = { $ref: '#/components/schemas/User' }
const content = { 'application/json': { schema: { oneOf: [ref, { type: 'array', items: ref }] } } }
const api = {
  openapi: '3.1.0',
  info: { title: 'API' },
  components: {
    schemas: {
      User: { properties: { manager: ref } },
      Admin: { allOf: [ref, { properties: { level: { type: 'integer' } } }] },
      Choice: { anyOf: [ref, { type: 'null' }] },
    },
    responses: { Ok: { content } },
  },
  paths: {
    '/users': {
      post: {
        requestBody: { content },
        responses: { 200: { $ref: '#/components/responses/Ok' }, 204: { description: 'empty' } },
      },
    },
  },
}
it('projects JSON request and response media with local references and status codes', () => {
  const result = contractDiagram(api, false)
  expect(result.nodes[0]).toMatchObject({
    table: {
      rows: [
        [
          'POST',
          '/users',
          '',
          'application/json · oneOf(User, User[])',
          '200',
          'application/json · oneOf(User, User[])',
        ],
        ['POST', '/users', '', 'application/json · oneOf(User, User[])', '204', ''],
      ],
    },
  })
})
it('keeps recursive references symbolic and preserves composition operators', () => {
  const models = contractDiagram(api, true)
  expect(JSON.stringify(models)).toContain('allOf(User, {level: integer})')
  expect(JSON.stringify(models)).toContain('anyOf(User, null)')
  expect(() =>
    contractDiagram(
      {
        ...api,
        components: { ...api.components, responses: { Ok: { $ref: '#/components/responses/Ok' } } },
      },
      false,
    ),
  ).toThrow(/reference/)
})
