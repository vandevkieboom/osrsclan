import { useMemo } from "react";
import {
  getMetricEntries,
  METRIC_GROUPS,
  type MetricOption,
  type WomBulkGainedEntry,
  type WomBulkHiscoresEntry,
} from "../../services/wom";
import { FoldMenu } from "./fold-menu";
import {
  formatGain,
  formatNumber,
  getMetricIcon,
  getMetricName,
  getMetricOption,
  getMetricValue,
} from "./hiscores-helpers";
import { PlayerTable, type TableColumn, type TableRow } from "./player-table";

type DataType = MetricOption["dataType"];

const GROUP_BY_TYPE: Record<DataType, string> = {
  skill: "Skills",
  boss: "Bosses",
  activity: "Activities",
  computed: "Activities",
};

const ALL_METRICS = METRIC_GROUPS.flatMap((group) => group.metrics);

const VALUE_NAMES: Record<DataType, string> = {
  skill: "Experience",
  boss: "Kills",
  activity: "Score",
  computed: "Hours",
};

function getColumns(dataType: DataType): TableColumn[] {
  const columns: TableColumn[] = [
    { name: VALUE_NAMES[dataType], width: "120px", kind: "main" },
    { name: "Past month", width: "110px", kind: "extra", color: "gain" },
    { name: "Global rank", width: "110px", kind: "extra", color: "dim" },
  ];
  return dataType === "skill"
    ? [{ name: "Level", width: "70px", kind: "extra" }, ...columns]
    : columns;
}

export function ClanHiscores({
  metric,
  onMetricChange,
  hiscores,
  gained,
  error,
  ...tableProps
}: {
  metric: string;
  onMetricChange: (metric: string) => void;
  hiscores: WomBulkHiscoresEntry[] | null;
  gained: Map<string, WomBulkGainedEntry> | null;
  error: string | null;
  search: string;
  rowFilter: ((row: TableRow) => boolean) | undefined;
  roles: Map<string, string> | null;
  ownName: string | null | undefined;
  onClearFilters: () => void;
}) {
  const dataType = getMetricOption(metric)?.dataType ?? "skill";

  const rows = useMemo<TableRow[]>(
    () =>
      getMetricEntries(hiscores ?? [], metric, dataType).map((entry, i) => {
        const { username, displayName, type } = entry.player;
        const gain = gained
          ?.get(username.toLowerCase())
          ?.data.find((d) => d.metric === metric)?.gained;
        const values = [
          formatNumber(getMetricValue(entry)),
          formatGain(gain ?? 0),
          formatNumber(entry.data.rank),
        ];
        return {
          username,
          displayName,
          type,
          place: i + 1,
          values:
            dataType === "skill"
              ? [formatNumber(entry.data.level), ...values]
              : values,
        };
      }),
    [hiscores, gained, metric, dataType],
  );

  return (
    <div className="hs-layout">
      <FoldMenu
        initialGroup={GROUP_BY_TYPE[dataType]}
        groups={["Skills", "Bosses", "Activities"].map((name) => ({
          name,
          items: ALL_METRICS.filter(
            (option) => GROUP_BY_TYPE[option.dataType] === name,
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              className={`hs-item${option.value === metric ? " active" : ""}`}
              aria-pressed={option.value === metric}
              onClick={() => onMetricChange(option.value)}
            >
              <img src={getMetricIcon(option.value)} alt="" />
              <span>{getMetricName(option.value)}</span>
            </button>
          )),
        }))}
      />
      <PlayerTable
        key={metric}
        columns={getColumns(dataType)}
        rows={rows}
        message={error ?? (hiscores ? undefined : "Loading...")}
        {...tableProps}
      />
    </div>
  );
}
