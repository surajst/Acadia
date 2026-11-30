import { Image, Text, type StyleProp, type ImageStyle } from 'react-native';

/**
 * Emoji drawn as Microsoft's Fluent 3D emoji (MIT licence, bundled under
 * assets/emoji3d with its licence file), so the kid screens look the same on
 * every phone instead of in each phone maker's emoji style. An emoji with no
 * bundled picture falls back to the phone's own.
 */
const PICTURES: Record<string, number> = {
  '🧑‍🚀': require('../../assets/emoji3d/astronaut.png'),
  '🎈': require('../../assets/emoji3d/balloon.png'),
  '🧺': require('../../assets/emoji3d/basket.png'),
  '🛏️': require('../../assets/emoji3d/bed.png'),
  '🔔': require('../../assets/emoji3d/bell.png'),
  '🚲': require('../../assets/emoji3d/bike.png'),
  '📚': require('../../assets/emoji3d/books.png'),
  '🧱': require('../../assets/emoji3d/brick.png'),
  '🧹': require('../../assets/emoji3d/broom.png'),
  '💡': require('../../assets/emoji3d/bulb.png'),
  '📅': require('../../assets/emoji3d/calendar.png'),
  '📷': require('../../assets/emoji3d/camera.png'),
  '🚗': require('../../assets/emoji3d/car.png'),
  '🛒': require('../../assets/emoji3d/cart.png'),
  '📊': require('../../assets/emoji3d/chart.png'),
  '✅': require('../../assets/emoji3d/check.png'),
  '🍫': require('../../assets/emoji3d/chocolate.png'),
  '🎬': require('../../assets/emoji3d/clapper.png'),
  '☁️': require('../../assets/emoji3d/cloud.png'),
  '🪙': require('../../assets/emoji3d/coin.png'),
  '🍳': require('../../assets/emoji3d/cooking.png'),
  '👑': require('../../assets/emoji3d/crown.png'),
  '🐶': require('../../assets/emoji3d/dog.png'),
  '🐬': require('../../assets/emoji3d/dolphin.png'),
  '🐲': require('../../assets/emoji3d/dragon.png'),
  '🔥': require('../../assets/emoji3d/fire.png'),
  '🦊': require('../../assets/emoji3d/fox.png'),
  '🐸': require('../../assets/emoji3d/frog.png'),
  '🎮': require('../../assets/emoji3d/gamepad.png'),
  '⚙️': require('../../assets/emoji3d/gear.png'),
  '💎': require('../../assets/emoji3d/gem.png'),
  '🎁': require('../../assets/emoji3d/gift.png'),
  '🌟': require('../../assets/emoji3d/glowstar.png'),
  '🎧': require('../../assets/emoji3d/headphone.png'),
  '💛': require('../../assets/emoji3d/heart.png'),
  '⏳': require('../../assets/emoji3d/hourglass.png'),
  '🍦': require('../../assets/emoji3d/icecream.png'),
  '🦁': require('../../assets/emoji3d/lion.png'),
  '🔒': require('../../assets/emoji3d/lock.png'),
  '🏅': require('../../assets/emoji3d/medal.png'),
  '💰': require('../../assets/emoji3d/moneybag.png'),
  '👵': require('../../assets/emoji3d/oldwoman.png'),
  '🦉': require('../../assets/emoji3d/owl.png'),
  '🎨': require('../../assets/emoji3d/palette.png'),
  '🐼': require('../../assets/emoji3d/panda.png'),
  '🎉': require('../../assets/emoji3d/party.png'),
  '🐷': require('../../assets/emoji3d/pig.png'),
  '🍕': require('../../assets/emoji3d/pizza.png'),
  '✈️': require('../../assets/emoji3d/plane.png'),
  '🍽️': require('../../assets/emoji3d/plate.png'),
  '🍿': require('../../assets/emoji3d/popcorn.png'),
  '🙋': require('../../assets/emoji3d/raisehand.png'),
  '🙌': require('../../assets/emoji3d/raisinghands.png'),
  '🚀': require('../../assets/emoji3d/rocket.png'),
  '🌱': require('../../assets/emoji3d/seedling.png'),
  '🛍️': require('../../assets/emoji3d/shoppingbags.png'),
  '🛝': require('../../assets/emoji3d/slide.png'),
  '⚽': require('../../assets/emoji3d/soccer.png'),
  '✨': require('../../assets/emoji3d/sparkles.png'),
  '⭐': require('../../assets/emoji3d/star.png'),
  '⏱️': require('../../assets/emoji3d/stopwatch.png'),
  '🏪': require('../../assets/emoji3d/store.png'),
  '🎯': require('../../assets/emoji3d/target.png'),
  '🧸': require('../../assets/emoji3d/teddy.png'),
  '💭': require('../../assets/emoji3d/thought.png'),
  '🐯': require('../../assets/emoji3d/tiger.png'),
  '🏆': require('../../assets/emoji3d/trophy.png'),
  '📺': require('../../assets/emoji3d/tv.png'),
  '🦄': require('../../assets/emoji3d/unicorn.png'),
  '⚡': require('../../assets/emoji3d/voltage.png'),
  '👋': require('../../assets/emoji3d/wave.png'),
  '🦸': require('../../assets/emoji3d/medal.png'),
  '🐕': require('../../assets/emoji3d/dog.png'),
  '🛏': require('../../assets/emoji3d/bed.png'),
  '🎁️': require('../../assets/emoji3d/gift.png'),
};

/** The emoji without variation selectors, so "🛏️" and "🛏" find the same picture. */
const bare = (e: string) => e.replace(/\uFE0F/g, '');
const BY_BARE: Record<string, number> = Object.fromEntries(Object.entries(PICTURES).map(([k, v]) => [bare(k), v]));

export function hasPicture(emoji: string | null | undefined): boolean {
  return !!emoji && !!BY_BARE[bare(emoji)];
}

export default function Emoji3D({ emoji, size = 40, style, label }: {
  emoji: string | null | undefined; size?: number; style?: StyleProp<ImageStyle>; label?: string;
}) {
  const e = emoji || '🎁';
  const pic = BY_BARE[bare(e)];
  if (!pic) {
    return <Text style={{ fontSize: size * 0.82, lineHeight: size, textAlign: 'center' }} accessibilityLabel={label}>{e}</Text>;
  }
  return (
    <Image source={pic} style={[{ width: size, height: size }, style]} resizeMode="contain"
      accessibilityLabel={label} accessibilityIgnoresInvertColors />
  );
}
