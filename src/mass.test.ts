import { test, expect } from 'vitest'
import { allocateMass, centigrams, formatGrams } from './mass'
import { score } from './model'

test('the scale keeps two decimal places, including zeros and the smallest unit', () => {
  expect([0, 1, 10, 100, 427106].map(formatGrams)).toEqual(['0.00', '0.01', '0.10', '1.00', '4271.06'])
  expect(centigrams(0.0049)).toBe(0)
  expect(centigrams(0.005)).toBe(1)
  expect(() => score(1.1, 2)).toThrow()
})

test('distribute hundredths over two or more pieces without losing weight', () => {
  expect(allocateMass(10000, [1, 1, 1])).toEqual([3334, 3333, 3333])
  expect(allocateMass(10001, [1, 1])).toEqual([5001, 5000])
  expect(allocateMass(100, [0.996, 0.004])).toEqual([100, 0])
  expect(allocateMass(100, [0.994, 0.006])).toEqual([99, 1])
  expect(allocateMass(10000, [33.332, 33.333, 33.335])).toEqual([3333, 3333, 3334])
})

test('PERFECT uses the two conserved readings and the physical fragment count', () => {
  const [a, b] = allocateMass(10000, [50.004, 49.996])
  expect(score(a, b)).toMatchObject({ diff: 0, grade: 'PERFECT', points: 100 })
  expect(score(a, b, 10000, 1, 3).grade).toBe('SSS')
  expect(score(5001, 5000)).toMatchObject({ diff: 1, grade: 'SSS', points: 99.95 })
})
