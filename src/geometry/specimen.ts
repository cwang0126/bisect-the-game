import { apple, type Apple } from '../items/apple'
import { carrot, type Carrot } from '../items/carrot'
import { avocado, type Avocado } from '../items/avocado'
import { banana, type Banana } from '../items/banana'

export type Specimen = Apple | Carrot | Avocado | Banana
export const generate = (spec: Specimen) =>
  spec.id === 'banana'
    ? banana(spec)
    : spec.id === 'carrot'
      ? carrot(spec)
      : spec.id === 'avocado'
        ? avocado(spec)
        : apple(spec)
