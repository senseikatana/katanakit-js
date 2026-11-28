export type {
	InsforgeAuthClientLike,
	InsforgeProviderOptions,
	InsforgeUserLike,
} from "./insforge.provider.js";
export { onInsforgeAuthProvider } from "./insforge.provider.js";
export {
	defineInsforgeConfig,
	onGetInsforgeClient,
	onIfDelete,
	onIfDownload,
	onIfGetPublicUrl,
	onIfInsert,
	onIfInvokeFunction,
	onIfListObjects,
	onIfRemove,
	onIfRpc,
	onIfSelect,
	onIfUpdate,
	onIfUpload,
} from "./insforge.service.js";
export type {
	IfConfig,
	IfInsertRows,
	IfInvokeOptions,
	IfListOptions,
	IfOrder,
	IfRpcCall,
	IfStorageRef,
	IfTableQuery,
	IfUpdatePatch,
	IfWriteQuery,
} from "@/types/index.js";
