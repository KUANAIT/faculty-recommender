import { useCallback, useEffect } from "react";
import { useAppDispatch, useAppSelector } from "@/app/store/hooks";
import { CatalogView } from "../components/CatalogView";
import { useCatalogFilters } from "../hooks/useCatalogFilters";
import { searchCatalogItems, selectCatalogSearch } from "../model/catalogSlice";

export function CatalogContainer() {
  const dispatch = useAppDispatch();
  const searchState = useAppSelector(selectCatalogSearch);
  const { filters, draftQuery, setDraftQuery, updateFilters, submitSearch } = useCatalogFilters();

  const load = useCallback(() => {
    void dispatch(searchCatalogItems(filters));
  }, [dispatch, filters]);

  useEffect(() => {
    load();
  }, [load]);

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
