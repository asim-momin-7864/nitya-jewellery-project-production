"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export interface CatalogCategoryChip {
  id: number;
  displayName: string;
  slug: string;
}

interface CatalogFiltersProps {
  categories: CatalogCategoryChip[];
}

export default function CatalogFilters({ categories }: CatalogFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const currentSearch = searchParams.get("q") ?? "";
  const currentCategory = searchParams.get("category") ?? "";
  const currentRentable = searchParams.get("rentable") === "true";
  const currentSort = searchParams.get("sort") ?? "newest";

  const [searchText, setSearchText] = useState(currentSearch);

  function updateParams(updates: Record<string, string | null>) {
    const nextParams = new URLSearchParams(searchParams.toString());

    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value.trim() === "") {
        nextParams.delete(key);
      } else {
        nextParams.set(key, value);
      }
    }

    const queryString = nextParams.toString();
    if (queryString.length > 0) {
      router.push(`/catalog?${queryString}`);
    } else {
      router.push("/catalog");
    }
  }

  function handleSearchSubmit(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    updateParams({ q: searchText.trim() });
  }

  function handleCategoryClick(slug: string) {
    if (currentCategory === slug) {
      updateParams({ category: null });
    } else {
      updateParams({ category: slug });
    }
  }

  function handleRentableToggle() {
    if (currentRentable) {
      updateParams({ rentable: null });
    } else {
      updateParams({ rentable: "true" });
    }
  }

  function handleSortChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;
    if (value === "newest") {
      updateParams({ sort: null });
    } else {
      updateParams({ sort: value });
    }
  }

  function handleClearAll() {
    setSearchText("");
    router.push("/catalog");
  }

  const hasActiveFilters =
    currentSearch.length > 0 ||
    currentCategory.length > 0 ||
    currentRentable ||
    currentSort !== "newest";

  let rentableButtonClass =
    "rounded-full border border-emerald-900/20 bg-white px-4 py-1.5 text-sm font-medium text-emerald-950 hover:bg-amber-50";
  if (currentRentable) {
    rentableButtonClass =
      "rounded-full border border-emerald-900 bg-emerald-950 px-4 py-1.5 text-sm font-medium text-amber-300";
  }

  return (
    <div className="space-y-4 rounded-xl border border-emerald-900/10 bg-white p-4">
      {/* Search + Sort Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-1 items-center gap-2"
        >
          <input
            type="text"
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
            }}
            placeholder="Search necklaces, earrings, bangles..."
            className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-emerald-900 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-md bg-emerald-950 px-4 py-2 text-sm font-medium text-amber-300 hover:bg-emerald-900"
          >
            Search
          </button>
        </form>

        <div className="flex items-center gap-2">
          <label
            htmlFor="catalogSort"
            className="text-xs font-medium uppercase text-neutral-500"
          >
            Sort
          </label>
          <select
            id="catalogSort"
            value={currentSort}
            onChange={handleSortChange}
            className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-emerald-900 focus:outline-none"
          >
            <option value="newest">Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Category Chips + Rentable Toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            updateParams({ category: null });
          }}
          className={
            currentCategory === ""
              ? "rounded-full border border-emerald-900 bg-emerald-950 px-4 py-1.5 text-sm font-medium text-amber-300"
              : "rounded-full border border-emerald-900/20 bg-white px-4 py-1.5 text-sm font-medium text-emerald-950 hover:bg-amber-50"
          }
        >
          All
        </button>

        {categories.map((category) => {
          const isSelected = currentCategory === category.slug;

          let chipClass =
            "rounded-full border border-emerald-900/20 bg-white px-4 py-1.5 text-sm font-medium text-emerald-950 hover:bg-amber-50";
          if (isSelected) {
            chipClass =
              "rounded-full border border-emerald-900 bg-emerald-950 px-4 py-1.5 text-sm font-medium text-amber-300";
          }

          return (
            <button
              key={category.id}
              type="button"
              onClick={() => {
                handleCategoryClick(category.slug);
              }}
              className={chipClass}
            >
              {category.displayName}
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleRentableToggle}
          className={rentableButtonClass}
        >
          {currentRentable ? "Rentable Only: On" : "Rentable Only"}
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClearAll}
            className="ml-auto text-sm font-medium text-neutral-500 hover:text-neutral-900 hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
