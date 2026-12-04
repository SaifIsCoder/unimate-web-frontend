import API_ENDPOINTS from "@/config/api";
import type { Paginated } from "@/types/academics";
import type { CommunityPost, CommunityPostDetail, PostStatus, CommentStatus } from "@/types/community";
import { buildQuery, httpDelete, httpGet, httpPatch } from "./http";

export const listPosts = async (
  { page = 1, limit = 20 }: { page?: number; limit?: number } = {},
): Promise<Paginated<CommunityPost>> => {
  const result = await httpGet<CommunityPost[] | Paginated<CommunityPost>>(
    API_ENDPOINTS.COMMUNITY.POSTS + buildQuery({ page, limit }),
  );

  // `GET /community/posts` returns a bare array in `data` rather than `{ data, meta }`.
  if (Array.isArray(result)) {
    const hasMore = limit > 0 && result.length === limit;
    return {
      data: result,
      meta: {
        total: (page - 1) * limit + result.length + (hasMore ? 1 : 0),
        page,
        limit,
      },
    };
  }

  return {
    data: Array.isArray(result?.data) ? result.data : [],
    meta: result?.meta ?? { total: 0, page, limit },
  };
};

export const getPostDetail = (
  id: string,
  { page = 1, limit = 50 }: { page?: number; limit?: number } = {},
) =>
  httpGet<CommunityPostDetail>(
    API_ENDPOINTS.COMMUNITY.POST(id) + buildQuery({ page, limit }),
  );

export const updatePostStatus = (id: string, status: PostStatus) =>
  httpPatch<CommunityPost>(API_ENDPOINTS.COMMUNITY.POST(id), { status });

export const deletePost = (id: string) =>
  httpDelete<CommunityPost>(API_ENDPOINTS.COMMUNITY.POST(id));

export const updateCommentStatus = (id: string, status: CommentStatus) =>
  httpPatch(API_ENDPOINTS.COMMUNITY.COMMENT(id), { status });

export const deleteComment = (id: string) =>
  httpDelete(API_ENDPOINTS.COMMUNITY.COMMENT(id));
