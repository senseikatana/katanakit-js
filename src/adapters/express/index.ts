export { onRequireCapability } from "./access.guard.js";
export { app, onGetApp, onStart } from "./app.js";
export {
	onExpressCreateProduct,
	onExpressDeleteProduct,
	onExpressGetAllProducts,
	onExpressGetProductById,
	onExpressUpdateProduct,
} from "./products.controller.js";
export { default as router } from "./router.js";
export {
	onExpressCreate,
	onExpressFinalize,
	onExpressGetApp,
	onExpressStart,
	onGetRawBody,
} from "./server.js";
