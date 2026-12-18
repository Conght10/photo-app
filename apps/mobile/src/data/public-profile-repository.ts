import type { Db } from '@/lib/supabase';
import { blockedReasonsOf, callRpc, failure, type MediaResult } from './media-result';
import type { PublicProfile, PublicProfileRepository } from './public-profile-types';

/** Hồ sơ công khai của thợ (UC-T02): đọc qua RLS, ghi `profiles.bio` trực tiếp + 3 RPC owner_*. */
export function createSupabasePublicProfileRepository(db: Db): PublicProfileRepository {
  return {
    async load(): Promise<MediaResult<PublicProfile>> {
      try {
        const [prof, pub, cats, regs] = await Promise.all([
          db.from('profiles').select('display_name, bio').maybeSingle(),
          db
            .from('photographer_public')
            .select('tagline, style_slugs, years_experience, cover_media_id, avatar_media_id')
            .maybeSingle(),
          db.from('photographer_categories').select('category_id'),
          db.from('photographer_regions').select('region_id, is_primary'),
        ]);
        if (prof.error || pub.error || cats.error || regs.error || !prof.data)
          return failure('NETWORK');
        return {
          ok: true,
          value: {
            displayName: prof.data.display_name,
            bio: prof.data.bio ?? '',
            tagline: pub.data?.tagline ?? '',
            yearsExperience: pub.data?.years_experience ?? null,
            styleSlugs: pub.data?.style_slugs ?? [],
            categoryIds: cats.data.map((c) => c.category_id),
            regionIds: regs.data.map((r) => r.region_id),
            primaryRegionId: regs.data.find((r) => r.is_primary)?.region_id ?? null,
            coverMediaId: pub.data?.cover_media_id ?? null,
            avatarMediaId: pub.data?.avatar_media_id ?? null,
          },
        };
      } catch {
        return failure('NETWORK');
      }
    },

    async loadCatalog() {
      try {
        const [cats, regs, styles] = await Promise.all([
          db.from('shoot_categories').select('id, name').order('sort_order'),
          db.from('regions').select('id, name').order('sort_order'),
          db.from('style_tags').select('slug, name').order('sort_order'),
        ]);
        if (cats.error || regs.error || styles.error) return failure('NETWORK');
        return {
          ok: true,
          value: { categories: cats.data, regions: regs.data, styles: styles.data },
        };
      } catch {
        return failure('NETWORK');
      }
    },

    async save(input) {
      try {
        const { data: session } = await db.auth.getSession();
        const uid = session.session?.user.id;
        if (!uid) return failure('NETWORK');
        const bio = input.bio.trim();
        const upd = await db
          .from('profiles')
          .update({ bio: bio === '' ? null : bio })
          .eq('id', uid);
        if (upd.error) return failure('NETWORK');
      } catch {
        return failure('NETWORK');
      }
      const profile = await callRpc(db, 'owner_update_public_profile', {
        p_tagline: input.tagline.trim() === '' ? null : input.tagline.trim(),
        p_style_slugs: input.styleSlugs,
        p_years_experience: input.yearsExperience,
      });
      if (!profile.ok) return profile;
      const blockedReasons = blockedReasonsOf(profile.value);
      if (input.categoryIds) {
        const r = await callRpc(db, 'owner_set_categories', { p_category_ids: input.categoryIds });
        if (!r.ok) return r;
      }
      if (input.regions) {
        const r = await callRpc(db, 'owner_set_regions', {
          p_region_ids: input.regions.ids,
          p_primary_id: input.regions.primaryId,
        });
        if (!r.ok) return r;
      }
      return { ok: true, value: { blockedReasons } };
    },
  };
}
