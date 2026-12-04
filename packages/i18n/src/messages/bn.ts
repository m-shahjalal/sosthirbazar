import type { Messages } from "./en";
import adminApiErrors from "../../messages/bn/admin/api-errors.json";
import adminAttributes from "../../messages/bn/admin/attributes.json";
import adminAuth from "../../messages/bn/admin/auth.json";
import adminBrand from "../../messages/bn/admin/brand.json";
import adminCategories from "../../messages/bn/admin/categories.json";
import adminChannel from "../../messages/bn/admin/channel.json";
import adminCommon from "../../messages/bn/admin/common.json";
import adminCustomers from "../../messages/bn/admin/customers.json";
import adminDashboard from "../../messages/bn/admin/dashboard.json";
import adminDiscounts from "../../messages/bn/admin/discounts.json";
import adminDiscountStatus from "../../messages/bn/admin/discount-status.json";
import adminDiscountType from "../../messages/bn/admin/discount-type.json";
import adminInventory from "../../messages/bn/admin/inventory.json";
import adminInvoice from "../../messages/bn/admin/invoice.json";
import adminLibrary from "../../messages/bn/admin/library.json";
import adminMenus from "../../messages/bn/admin/menus.json";
import adminNav from "../../messages/bn/admin/nav.json";
import adminOptions from "../../messages/bn/admin/options.json";
import adminOrder from "../../messages/bn/admin/order.json";
import adminOrders from "../../messages/bn/admin/orders.json";
import adminOrderStatus from "../../messages/bn/admin/order-status.json";
import adminPayments from "../../messages/bn/admin/payments.json";
import adminPaymentStatus from "../../messages/bn/admin/payment-status.json";
import adminPhoneOrder from "../../messages/bn/admin/phone-order.json";
import adminProductDetails from "../../messages/bn/admin/product-details.json";
import adminProductForm from "../../messages/bn/admin/product-form.json";
import adminProducts from "../../messages/bn/admin/products.json";
import adminProductStatus from "../../messages/bn/admin/product-status.json";
import adminReports from "../../messages/bn/admin/reports.json";
import adminSettings from "../../messages/bn/admin/settings.json";
import adminStockLevel from "../../messages/bn/admin/stock-level.json";
import adminStore from "../../messages/bn/admin/store.json";
import adminStorefrontPage from "../../messages/bn/admin/storefront-page.json";
import adminStorefrontStatus from "../../messages/bn/admin/storefront-status.json";
import adminTracking from "../../messages/bn/admin/tracking.json";
import adminUnits from "../../messages/bn/admin/units.json";
import adminUser from "../../messages/bn/admin/user.json";
import adminVariants from "../../messages/bn/admin/variants.json";
import adminZones from "../../messages/bn/admin/zones.json";
import app from "../../messages/bn/app.json";
import command from "../../messages/bn/command.json";
import form from "../../messages/bn/form.json";
import layout from "../../messages/bn/layout.json";
import overlay from "../../messages/bn/overlay.json";
import storefrontAccount from "../../messages/bn/storefront/account.json";
import storefrontCart from "../../messages/bn/storefront/cart.json";
import storefrontCheckout from "../../messages/bn/storefront/checkout.json";
import storefrontConsent from "../../messages/bn/storefront/consent.json";
import storefrontContactPage from "../../messages/bn/storefront/contact-page.json";
import storefrontFilters from "../../messages/bn/storefront/filters.json";
import storefrontLogin from "../../messages/bn/storefront/login.json";
import storefrontMeta from "../../messages/bn/storefront/meta.json";
import storefrontNav from "../../messages/bn/storefront/nav.json";
import storefrontOrder from "../../messages/bn/storefront/order.json";
import storefrontOrderPage from "../../messages/bn/storefront/order-page.json";
import storefrontOrderPayment from "../../messages/bn/storefront/order-payment.json";
import storefrontPages from "../../messages/bn/storefront/pages.json";
import storefrontPayment from "../../messages/bn/storefront/payment.json";
import storefrontPolicies from "../../messages/bn/storefront/policies.json";
import storefrontProduct from "../../messages/bn/storefront/product.json";
import storefrontSaved from "../../messages/bn/storefront/saved.json";
import storefrontShell from "../../messages/bn/storefront/shell.json";
import storefrontTrack from "../../messages/bn/storefront/track.json";
import storefrontVariant from "../../messages/bn/storefront/variant.json";
import table from "../../messages/bn/table.json";
import ui from "../../messages/bn/ui.json";

/** The Bangla catalog; it must have exactly the shape of `en`. The JSON lives in `messages/bn`. */
export const bn: Messages = {
  ...app,
  ui,
  table,
  form,
  layout,
  overlay,
  command,
  storefront: {
    variant: storefrontVariant,
    nav: storefrontNav,
    track: storefrontTrack,
    shell: storefrontShell,
    pages: storefrontPages,
    filters: storefrontFilters,
    cart: storefrontCart,
    order: storefrontOrder,
    saved: storefrontSaved,
    product: storefrontProduct,
    meta: storefrontMeta,
    consent: storefrontConsent,
    contactPage: storefrontContactPage,
    policies: storefrontPolicies,
    checkout: storefrontCheckout,
    payment: storefrontPayment,
    orderPage: storefrontOrderPage,
    orderPayment: storefrontOrderPayment,
    login: storefrontLogin,
    account: storefrontAccount,
  },
  admin: {
    brand: adminBrand,
    nav: adminNav,
    common: adminCommon,
    orderStatus: adminOrderStatus,
    channel: adminChannel,
    paymentStatus: adminPaymentStatus,
    dashboard: adminDashboard,
    productStatus: adminProductStatus,
    products: adminProducts,
    orders: adminOrders,
    order: adminOrder,
    productForm: adminProductForm,
    productDetails: adminProductDetails,
    variants: adminVariants,
    units: adminUnits,
    library: adminLibrary,
    options: adminOptions,
    attributes: adminAttributes,
    apiErrors: adminApiErrors,
    customers: adminCustomers,
    phoneOrder: adminPhoneOrder,
    invoice: adminInvoice,
    stockLevel: adminStockLevel,
    inventory: adminInventory,
    storefrontPage: adminStorefrontPage,
    menus: adminMenus,
    categories: adminCategories,
    discountType: adminDiscountType,
    discountStatus: adminDiscountStatus,
    discounts: adminDiscounts,
    reports: adminReports,
    zones: adminZones,
    tracking: adminTracking,
    storefrontStatus: adminStorefrontStatus,
    store: adminStore,
    settings: adminSettings,
    payments: adminPayments,
    user: adminUser,
    auth: adminAuth,
  },
};
