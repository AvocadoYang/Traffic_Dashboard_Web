import { useQuery } from "@tanstack/react-query";
import client from "./axiosClient";
import { z } from "zod";

const schema = z
  .array(
    z.object({
      id: z.string(),
      full_name: z.string(),
      serialNum: z.string(),
      is_enable: z.boolean(),
      display_color: z.string().nullish(),
      ip: z.string().nullish(),
      Robot_type: z.object({
        id: z.string(),
        name: z.string(),
        value: z.string(),
      }),
    }),
  )
  .optional();

const getRegisterAmr = async () => {
  const { data } = await client.get<unknown>("api/setting/all-register");
  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const useRegisterAmr = () => {
  return useQuery({ queryKey: ["all-register-amr"], queryFn: getRegisterAmr });
};

export default useRegisterAmr;
