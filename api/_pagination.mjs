export function readPagination(searchParams) {
  const batch = Number(searchParams.get('batch') ?? 200);
  const offset = Number(searchParams.get('offset') ?? 0);
  if (!Number.isSafeInteger(batch) || batch < 1 || batch > 200 || !Number.isSafeInteger(offset) || offset < 0 || offset > 10000000) {
    return null;
  }
  return { batch, offset };
}

export function paginationMetadata(length, { batch, offset }) {
  const hasMore = length > batch;
  return { has_more: hasMore, next_offset: hasMore ? offset + batch : null };
}
