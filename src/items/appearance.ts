import type { Specimen } from '../geometry/specimen'
import type { Appearance } from './common'

export async function loadAppearance(spec: Specimen): Promise<Appearance> {
  switch (spec.id) {
    case 'apple':
      return (await import('./apple/appearance')).appleAppearance(spec)
    case 'carrot':
      return (await import('./carrot/appearance')).carrotAppearance(spec)
    case 'avocado':
      return (await import('./avocado/appearance')).avocadoAppearance(spec)
    case 'banana':
      return (await import('./banana/appearance')).bananaAppearance(spec)
    case 'soccer-ball':
      return (await import('./soccer-ball/appearance')).soccerBallAppearance(spec)
    case 'drink-bottle':
      return (await import('./drink-bottle/appearance')).drinkBottleAppearance(spec)
    case 'coffee-mug':
      return (await import('./coffee-mug/appearance')).coffeeMugAppearance(spec)
    case 'plush-bear':
      return (await import('./plush-bear/appearance')).plushBearAppearance(spec)
    case 'sunflower':
      return (await import('./sunflower/appearance')).sunflowerAppearance(spec)
    case 'donut':
      return (await import('./donut/appearance')).donutAppearance(spec)
    case 'cake-slice':
      return (await import('./cake-slice/appearance')).cakeSliceAppearance(spec)
    case 'burger':
      return (await import('./burger/appearance')).burgerAppearance(spec)
    case 'croissant':
      return (await import('./croissant/appearance')).croissantAppearance(spec)
    case 'daruma-tumbler':
      return (await import('./daruma-tumbler/appearance')).darumaTumblerAppearance(spec)
    case 'mystery-gift':
      return (await import('./mystery-gift/appearance')).mysteryGiftAppearance(spec)
    case 'toothpaste-tube':
      return (await import('./toothpaste-tube/appearance')).toothpasteTubeAppearance(spec)
    case 'rubber-duck':
      return (await import('./rubber-duck/appearance')).rubberDuckAppearance(spec)
    case 'bowling-pin':
      return (await import('./bowling-pin/appearance')).bowlingPinAppearance(spec)
    case 'alarm-clock':
      return (await import('./alarm-clock/appearance')).alarmClockAppearance(spec)
  }
}
