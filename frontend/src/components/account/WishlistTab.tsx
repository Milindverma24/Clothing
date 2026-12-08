import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { ButtonLink, EmptyState, ErrorState, SectionHeader, SkeletonRows } from './AccountUI';
import { ChatProductCard } from '../chat/ChatProductCard';
import { fromSearchItem, storefrontId } from '../chat/chatProduct';
import { useAccountWishlist } from '../../hooks/useAccountData';
import { useShop } from '../../context/ShopContext';

/**
 * Saved pieces from the server, filtered by the shop's live wishlist so removing one with the heart
 * takes it off the grid straight away.
 */
export const WishlistTab: React.FC = () => {
  const navigate = useNavigate();
  const { isInWishlist } = useShop();
  const wishlist = useAccountWishlist();
  const items = (wishlist.data || []).map(fromSearchItem).filter((p) => isInWishlist(storefrontId(p)));

  return (
    <div>
      <SectionHeader
        title="Wishlist"
        subtitle={items.length ? `${items.length} saved piece${items.length === 1 ? '' : 's'}. Pick a size to add one to your bag.` : undefined}
      />
      {wishlist.isPending ? (
        <SkeletonRows rows={2} height="h-64" />
      ) : wishlist.isError ? (
        <ErrorState message="We could not load your wishlist." onRetry={() => wishlist.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="Your wishlist is empty"
          message="Save pieces you want to come back to."
          action={<ButtonLink to="/shop">Explore products</ButtonLink>}
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {items.map((product) => (
            <ChatProductCard
              key={String(product.id)}
              product={product}
              onOpen={(p) => navigate(`/products/${p.slug || storefrontId(p)}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
