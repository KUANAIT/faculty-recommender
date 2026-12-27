import { useCallback } from "react";
import { useAbortableRequest, useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import { CatalogView } from "../components/CatalogView";
import { useCatalogFilters } from "../hooks/useCatalogFilters";
import { searchCatalogItems, selectCatalogSearch } from "../model/catalogSlice";

export function CatalogContainer() {
  const dispatch = useFeatureDispatch();
  const searchState = useFeatureSelector(selectCatalogSearch);
  const { filters, draftQuery, setDraftQuery, updateFilters, submitSearch } = useCatalogFilters();

  const load = useAbortableRequest(
    useCallback(() => dispatch(searchCatalogItems(filters)), [dispatch, filters]),
  );

  return (
    <CatalogView
      searchState={searchState}
      filters={filters}
      draftQuery={draftQuery}
      onDraftChange={setDraftQuery}
      onUpdateFilters={updateFilters}
      onSubmitSearch={submitSearch}
      onRetry={load}
    />
  );
}
