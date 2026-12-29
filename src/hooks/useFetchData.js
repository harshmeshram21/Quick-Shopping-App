import { useEffect } from "react";
import { fetchData } from "../features/dataSlice";
import { useDispatch, useSelector } from "react-redux";

function useFetchData() {
  const dispatch = useDispatch();
  const { items, status, error } = useSelector((state) => state.data);

  useEffect(() => {
    if (status === "idle") {
      dispatch(fetchData());
    }
  }, [dispatch, status]);

  return { items, status, error };
}

export default useFetchData;
