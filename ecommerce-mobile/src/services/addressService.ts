import { api } from "./api";

export type AddressLabel = "Home" | "Work" | "Other";

export type Address = {
  id: number;
  label: AddressLabel;
  fullName: string;
  phone: string;
  /** House number, building, street and area. */
  line: string;
  city: string;
  pincode: string;
  isDefault: boolean;
};

export type AddressInput = Omit<Address, "id" | "isDefault"> & { isDefault?: boolean };

export async function getAddresses() {
  const { data } = await api.get<Address[]>("/addresses");
  return data;
}

export async function createAddress(input: AddressInput) {
  const { data } = await api.post<Address>("/addresses", input);
  return data;
}

export async function updateAddress(id: number, input: AddressInput) {
  const { data } = await api.put<Address>(`/addresses/${id}`, input);
  return data;
}

export async function setDefaultAddress(id: number) {
  const { data } = await api.put<Address>(`/addresses/${id}/default`);
  return data;
}

export async function deleteAddress(id: number) {
  await api.delete(`/addresses/${id}`);
}
