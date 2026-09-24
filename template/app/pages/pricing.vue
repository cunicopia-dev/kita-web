<script setup lang="ts">
// Starter pricing page (guest tier, prerendered).
const { brand } = useAppConfig()
useSeoMeta({ title: `Pricing · ${brand.name}`, description: `Plans and pricing for ${brand.name}.` })

const plans = [
  { title: 'Free', description: 'For trying it out.', price: '$0', features: ['Guest browsing', 'Core features'], button: { label: 'Start free', to: '/signup', variant: 'subtle' as const } },
  { title: 'Pro', description: 'For daily use.', price: '$19', billingCycle: '/month', highlight: true, features: ['Everything in Free', 'API access', 'Priority support'], button: { label: 'Go Pro', to: '/signup' } },
]
</script>

<template>
  <UContainer>
    <UPageHeader title="Pricing" description="Simple plans. Cancel any time." />
    <UPageBody>
      <UPricingPlans :plans="plans" />
    </UPageBody>
  </UContainer>
</template>
