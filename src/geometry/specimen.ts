import { apple, appleParameters, type Apple } from '../items/apple'
import { carrot, carrotParameters, type Carrot } from '../items/carrot'
import { avocado, avocadoParameters, type Avocado } from '../items/avocado'
import { banana, bananaParameters, type Banana } from '../items/banana'
import { soccerBall, soccerBallParameters, type SoccerBall } from '../items/soccer-ball'
import { drinkBottle, drinkBottleParameters, type DrinkBottle } from '../items/drink-bottle'
import { coffeeMug, coffeeMugParameters, type CoffeeMug } from '../items/coffee-mug'
import { plushBear, plushBearParameters, type PlushBear } from '../items/plush-bear'
import { sunflower, sunflowerParameters, type Sunflower } from '../items/sunflower'
import { donut, donutParameters, type Donut } from '../items/donut'
import { cakeSlice, cakeSliceParameters, type CakeSlice } from '../items/cake-slice'
import { burger, burgerParameters, type Burger } from '../items/burger'
import { croissant, croissantParameters, type Croissant } from '../items/croissant'
import { darumaTumbler, darumaTumblerParameters, type DarumaTumbler } from '../items/daruma-tumbler'
import { mysteryGift, mysteryGiftParameters, type MysteryGift } from '../items/mystery-gift'
import { toothpasteTube, toothpasteTubeParameters, type ToothpasteTube } from '../items/toothpaste-tube'
import { rubberDuck, rubberDuckParameters, type RubberDuck } from '../items/rubber-duck'
import { bowlingPin, bowlingPinParameters, type BowlingPin } from '../items/bowling-pin'
import { alarmClock, alarmClockParameters, type AlarmClock } from '../items/alarm-clock'
import type { Solid } from './solid'

export type Specimen =
  | Apple
  | Carrot
  | Avocado
  | Banana
  | SoccerBall
  | DrinkBottle
  | CoffeeMug
  | PlushBear
  | Sunflower
  | Donut
  | CakeSlice
  | Burger
  | Croissant
  | DarumaTumbler
  | MysteryGift
  | ToothpasteTube
  | RubberDuck
  | BowlingPin
  | AlarmClock

export function specimenParameters(kind: string, seed: number): Specimen | null {
  switch (kind) {
    case 'apple':
      return appleParameters(seed)
    case 'carrot':
      return carrotParameters(seed)
    case 'avocado':
      return avocadoParameters(seed)
    case 'banana':
      return bananaParameters(seed)
    case 'soccer-ball':
      return soccerBallParameters(seed)
    case 'drink-bottle':
      return drinkBottleParameters(seed)
    case 'coffee-mug':
      return coffeeMugParameters(seed)
    case 'plush-bear':
      return plushBearParameters(seed)
    case 'sunflower':
      return sunflowerParameters(seed)
    case 'donut':
      return donutParameters(seed)
    case 'cake-slice':
      return cakeSliceParameters(seed)
    case 'burger':
      return burgerParameters(seed)
    case 'croissant':
      return croissantParameters(seed)
    case 'daruma-tumbler':
      return darumaTumblerParameters(seed)
    case 'mystery-gift':
      return mysteryGiftParameters(seed)
    case 'toothpaste-tube':
      return toothpasteTubeParameters(seed)
    case 'rubber-duck':
      return rubberDuckParameters(seed)
    case 'bowling-pin':
      return bowlingPinParameters(seed)
    case 'alarm-clock':
      return alarmClockParameters(seed)
    default:
      return null
  }
}

export function generate(spec: Specimen): Solid {
  switch (spec.id) {
    case 'apple':
      return apple(spec)
    case 'carrot':
      return carrot(spec)
    case 'avocado':
      return avocado(spec)
    case 'banana':
      return banana(spec)
    case 'soccer-ball':
      return soccerBall(spec)
    case 'drink-bottle':
      return drinkBottle(spec)
    case 'coffee-mug':
      return coffeeMug(spec)
    case 'plush-bear':
      return plushBear(spec)
    case 'sunflower':
      return sunflower(spec)
    case 'donut':
      return donut(spec)
    case 'cake-slice':
      return cakeSlice(spec)
    case 'burger':
      return burger(spec)
    case 'croissant':
      return croissant(spec)
    case 'daruma-tumbler':
      return darumaTumbler(spec)
    case 'mystery-gift':
      return mysteryGift(spec)
    case 'toothpaste-tube':
      return toothpasteTube(spec)
    case 'rubber-duck':
      return rubberDuck(spec)
    case 'bowling-pin':
      return bowlingPin(spec)
    case 'alarm-clock':
      return alarmClock(spec)
  }
}
