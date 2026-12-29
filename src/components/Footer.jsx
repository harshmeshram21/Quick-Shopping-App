import {
  FaFacebookF,
  FaTwitter,
  FaInstagram,
  FaYoutube,
  FaPhoneAlt,
  FaEnvelope,
  FaGooglePlay,
  FaApple,
} from "react-icons/fa";
import { Link } from "react-router-dom";

function Footer() {
  return (
    <footer className="bg-blue-500 text-white pt-10 pb-5">
      <div className="max-w-screen-xl mx-auto px-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-8">
        {/* Shop */}
        <div>
          <h3 className="text-lg font-semibold mb-4">Shop</h3>
          <ul className="space-y-2 text-sm opacity-90">
            <li><Link to="/home" className="hover:underline">Catalog</Link></li>
            <li><Link to="/cart" className="hover:underline">Shopping Cart</Link></li>
            <li><Link to="/orders" className="hover:underline">Orders</Link></li>
            <li><Link to="/profile" className="hover:underline">Profile</Link></li>
          </ul>
        </div>

        {/* Help */}
        <div>
          <h3 className="text-lg font-semibold mb-4">Help</h3>
          <ul className="space-y-2 text-sm opacity-90">
            <li><Link to="/contact" className="hover:underline">Contact Us</Link></li>
            <li><Link to="/orders" className="hover:underline">Track &amp; Cancel Orders</Link></li>
            <li><Link to="/cart" className="hover:underline">Checkout</Link></li>
          </ul>
        </div>

        {/* Account */}
        <div>
          <h3 className="text-lg font-semibold mb-4">Account</h3>
          <ul className="space-y-2 text-sm opacity-90">
            <li><Link to="/profile" className="hover:underline">Account Details</Link></li>
            <li><Link to="/" className="hover:underline">Login</Link></li>
          </ul>
        </div>

        {/* Contact */}
        <div>
          <h3 className="text-lg font-semibold mb-4">Contact</h3>
          <ul className="space-y-3 text-sm opacity-90">
            <li className="flex items-center space-x-2">
              <FaPhoneAlt />
              <span>+1 800 123 4567</span>
            </li>
            <li className="flex items-center space-x-2">
              <FaEnvelope />
              <span>support@ecomshop.com</span>
            </li>
            <li>123 Market Street, Ecom City</li>
          </ul>
        </div>

        {/* Social & Apps */}
        <div>
          <h3 className="text-lg font-semibold mb-4">Download App</h3>
          <div className="flex space-x-4 mb-4">
            <a
              href="https://play.google.com/store"
              target="_blank"
              rel="noreferrer"
              aria-label="Google Play"
            >
              <FaGooglePlay size={24} />
            </a>
            <a
              href="https://www.apple.com/app-store/"
              target="_blank"
              rel="noreferrer"
              aria-label="Apple App Store"
            >
              <FaApple size={24} />
            </a>
          </div>
          <h3 className="text-lg font-semibold mb-2">Follow Us</h3>
          <div className="flex space-x-4">
            <a href="https://facebook.com" target="_blank" rel="noreferrer" aria-label="Facebook">
              <FaFacebookF />
            </a>
            <a href="https://twitter.com" target="_blank" rel="noreferrer" aria-label="Twitter">
              <FaTwitter />
            </a>
            <a href="https://instagram.com" target="_blank" rel="noreferrer" aria-label="Instagram">
              <FaInstagram />
            </a>
            <a href="https://youtube.com" target="_blank" rel="noreferrer" aria-label="YouTube">
              <FaYoutube />
            </a>
          </div>
        </div>
      </div>

      <div className="bg-blue-500 mt-10 pt-5 text-center text-sm opacity-70">
        &copy; {new Date().getFullYear()} Quick Shopping. All rights reserved.
      </div>
    </footer>
  );
}

export default Footer;
