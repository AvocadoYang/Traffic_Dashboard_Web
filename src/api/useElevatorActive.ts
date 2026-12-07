import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.object({
  is_active: z.boolean(),
});

const getData = async () => {
  const { data } = await client.get<unknown>("api/corning/elevator-mission");
  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const useElevatorActive = () => {
  return useQuery({
    queryKey: ["elevator-active"],
    queryFn: getData,
  });
};

export default useElevatorActive;
