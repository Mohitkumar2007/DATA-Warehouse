import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { DataTable, Pagination } from "./shared";
import { number, percent } from "../utils/format";
describe("Data truth and exploration controls", () => {
  it("preserves unavailable values and displays proportions as percentages", () => {
    expect(number(null)).toBe("Not available");
    expect(number(0)).toBe("0");
    expect(percent(0.8)).toBe("80.0%");
  });
  it("exposes a keyboard-operable rule row and sorting", () => {
    const select = vi.fn();
    const sort = vi.fn();
    render(
      <DataTable
        columns={[{ key: "lift", label: "Lift" }]}
        rows={[{ id: "rule-1", lift: 1.6 }]}
        onRowClick={select}
        onSort={sort}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Lift" }));
    expect(sort).toHaveBeenCalledWith("lift");
    fireEvent.keyDown(screen.getByText("1.6").closest("tr")!, { key: "Enter" });
    expect(select).toHaveBeenCalledWith({ id: "rule-1", lift: 1.6 });
  });
  it("prevents pagination past the last record", () => {
    render(
      <Pagination offset={20} limit={20} total={25} onChange={() => {}} />,
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByText("21–25 of 25 records")).toBeInTheDocument();
  });
});
