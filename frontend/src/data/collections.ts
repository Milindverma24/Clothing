import type { Coupon, CollectionItem } from '../types';

export const COUPONS: Coupon[] = [
  {
    code: 'WELCOME10',
    type: 'PERCENTAGE',
    value: 10,
    minimumCartValue: 999,
    maximumDiscount: 1000,
    status: 'ACTIVE',
    description: '10% off on your first order',
  },
  {
    code: 'SAVE500',
    type: 'FIXED_AMOUNT',
    value: 500,
    minimumCartValue: 2499,
    status: 'ACTIVE',
    description: 'Flat ₹500 off on orders above ₹2,499',
  },
  {
    code: 'FREESHIP',
    type: 'FREE_SHIPPING',
    value: 0,
    minimumCartValue: 799,
    status: 'ACTIVE',
    description: 'Free standard delivery across India',
  },
  {
    code: 'MILIND10',
    type: 'FIXED_AMOUNT',
    value: 150,
    minimumCartValue: 1299,
    status: 'ACTIVE',
    description: 'Exclusive ₹150 off',
  },
];

export const COLLECTIONS: CollectionItem[] = [
  {
    id: 'essentials',
    name: 'The Essentials',
    slug: 'essentials',
    tagline: 'The pieces everything else is built around.',
    description: 'Everyday shirts, T-shirts, jeans and shoes in black, white, navy, grey and brown.',
    image: '/images/collection-essentials.jpg',
    featured: true,
  },
  {
    id: 'new-arrivals',
    name: 'New in',
    slug: 'new-arrivals',
    tagline: 'The latest additions to the store.',
    description: 'Our most recent clothing, footwear and accessories, newest first.',
    image: '/images/collection-new-arrivals.jpg',
    featured: true,
  },
  {
    id: 'streetwear',
    name: 'Sport & street',
    slug: 'streetwear',
    tagline: 'Relaxed fits and things to move in.',
    description: 'Sports shoes, track pants, sweatshirts, shorts, caps and backpacks.',
    image: '/images/collection-streetwear.jpg',
    featured: true,
  },
];
