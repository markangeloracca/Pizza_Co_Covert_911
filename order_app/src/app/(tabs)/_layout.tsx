import { NativeTabs } from 'expo-router/native-tabs';

import { useCartCount } from '@/store/cart';

/**
 * Native bottom tabs (react-native-skills: navigation-native-navigators).
 * A live badge shows the cart count — standard, non-suspicious app behavior.
 */
export default function TabsLayout() {
  const count = useCartCount();

  return (
    <NativeTabs>
      <NativeTabs.Trigger name="menu">
        <NativeTabs.Trigger.Icon sf="fork.knife" md="restaurant_menu" />
        <NativeTabs.Trigger.Label>Menu</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="cart">
        <NativeTabs.Trigger.Icon sf="cart.fill" md="shopping_cart" />
        <NativeTabs.Trigger.Label>Cart</NativeTabs.Trigger.Label>
        {count > 0 ? (
          <NativeTabs.Trigger.Badge>{String(count)}</NativeTabs.Trigger.Badge>
        ) : null}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="account">
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="person" />
        <NativeTabs.Trigger.Label>Account</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
