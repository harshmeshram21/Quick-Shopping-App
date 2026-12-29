import { useMemo, useState } from "react";
import { useDispatch } from "react-redux";
import { fetchData } from "../features/dataSlice";
import useFetchData from "../hooks/useFetchData";
import Card from "./Card";
import Loading from "./Loading";

function CardList() {
  const dispatch = useDispatch();
  const { items, status, error } = useFetchData();
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [sortBy, setSortBy] = useState("default");
  const itemPerPage = 8;

  const categories = useMemo(() => {
    const unique = new Set(
      items.map((item) => item.category).filter(Boolean)
    );
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matches = items.filter((item) => {
      if (selectedCategory !== "all" && item.category !== selectedCategory) {
        return false;
      }
      if (!query) return true;
      return [item.title, item.brand, item.category, item.description]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(query));
    });

    if (sortBy === "price-asc") {
      return [...matches].sort((a, b) => a.price - b.price);
    }
    if (sortBy === "price-desc") {
      return [...matches].sort((a, b) => b.price - a.price);
    }
    if (sortBy === "rating-desc") {
      return [...matches].sort((a, b) => b.rating - a.rating);
    }
    return matches;
  }, [items, searchQuery, selectedCategory, sortBy]);

  const totalPage = Math.max(1, Math.ceil(filteredItems.length / itemPerPage));
  const safePage = Math.min(currentPage, totalPage);
  const startIndex = (safePage - 1) * itemPerPage;
  const currentItems = filteredItems.slice(startIndex, startIndex + itemPerPage);

  const handleSearchChange = (event) => {
    setSearchQuery(event.target.value);
    setCurrentPage(1);
  };

  const handleCategoryChange = (event) => {
    setSelectedCategory(event.target.value);
    setCurrentPage(1);
  };

  const handleSortChange = (event) => {
    setSortBy(event.target.value);
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedCategory("all");
    setSortBy("default");
    setCurrentPage(1);
  };

  if (status === "loading") return <Loading />;
  if (status === "failed")
    return (
      <div className="flex flex-col items-center justify-center gap-4 h-screen">
        <h4 className="text-lg font-semibold text-red-600">{error}</h4>
        <button
          type="button"
          onClick={() => dispatch(fetchData())}
          className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 transition"
        >
          Retry
        </button>
      </div>
    );

  return (
    <div className="mx-auto max-w-full px-8 sm:max-w-screen-sm md:max-w-screen-md lg:max-w-screen-lg xl:max-w-screen-xl">
      {/* Search, category & sort controls */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between pt-4 pb-2">
        <input
          type="search"
          aria-label="Search products"
          placeholder="Search products, brands, or categories..."
          value={searchQuery}
          onChange={handleSearchChange}
          className="w-full md:w-80 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />

        <div className="flex flex-wrap gap-3 items-center">
          <select
            aria-label="Filter by category"
            value={selectedCategory}
            onChange={handleCategoryChange}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Categories</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={handleSortChange}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="default">Sort: Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="rating-desc">Rating: High to Low</option>
          </select>

          {(searchQuery || selectedCategory !== "all" || sortBy !== "default") && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-3 py-2 text-sm text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200 transition"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="my-12 rounded-lg border border-gray-200 bg-gray-50 p-8 text-center">
          <p className="text-gray-600 mb-4">No products match your filters.</p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 transition"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          {/* displaying cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-14 py-6 justify-items-center">
            {currentItems.map((product) => (
              <Card key={product.id} product={product} />
            ))}
          </div>

          {/* pagination */}
          <div className="flex justify-center items-center mt-4 space-x-4">
            <button
              className={`px-4 py-2 rounded-lg transition ${
                safePage === 1
                  ? "bg-gray-300 cursor-not-allowed"
                  : "bg-blue-500 text-white hover:bg-blue-600"
              }`}
              disabled={safePage === 1}
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
            >
              Prev
            </button>
            <span className="text-lg font-medium">{`${safePage} of ${totalPage}`}</span>
            <button
              className={`px-4 py-2 rounded-lg transition ${
                safePage === totalPage
                  ? "bg-gray-300 cursor-not-allowed"
                  : "bg-blue-500 text-white hover:bg-blue-600"
              }`}
              disabled={safePage === totalPage}
              onClick={() =>
                setCurrentPage((prev) => Math.min(prev + 1, totalPage))
              }
            >
              Next
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default CardList;
