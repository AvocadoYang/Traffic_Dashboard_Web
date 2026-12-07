import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";
import { setAmrColorOrder } from "@/utils/utils";

const getName = async () => {
  const { data } = await client.get<unknown>("api/test/all-amr-name");
  const schema = () =>
    z.object({
      isSim: z.boolean(),
      amrs: z.array(
        z.object({
          amrId: z.string(),
          serialNumber: z.string(),
          isReal: z.boolean(),
          color: z.string().nullish(),
        }),
      ),
    });

  const names = await schema().parseAsync(data);
  // 車輛識別色依這份名單分配 (見 utils 的 amrId2ColorRainbow)
  setAmrColorOrder(
    names.amrs.map((a) => a.amrId),
    Object.fromEntries(
      names.amrs
        .filter((a) => a.color)
        .map((a) => [a.amrId, a.color as string]),
    ),
  );
  return names;
};

const useName = () => {
  return useQuery({
    queryKey: ["all-amr-name"],
    queryFn: () => {
      return getName();
    },
  });
};

export default useName;
