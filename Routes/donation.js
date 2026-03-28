// routes/donation.js
const Razorpay = require('razorpay');
const crypto = require('crypto');

module.exports = (app) => {
    // Initialize Razorpay
    const razorpay = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET
    });

    // Donation page
    app.get('/donate', (req, res) => {
        res.sendFile(path.join(__dirname, '../views/donate.html'));
    });

    // Create order
    app.post('/api/create-order', async (req, res) => {
        try {
            const { amount, currency = 'INR' } = req.body;
            
            const options = {
                amount: amount * 100, // Razorpay expects amount in paise
                currency,
                receipt: `receipt_${Date.now()}`,
                payment_capture: 1
            };

            const order = await razorpay.orders.create(options);
            
            res.json({
                success: true,
                orderId: order.id,
                amount: order.amount,
                currency: order.currency
            });
        } catch (error) {
            console.error('Order creation error:', error);
            res.status(500).json({ error: 'Failed to create order' });
        }
    });

    // Verify payment
    app.post('/api/verify-payment', async (req, res) => {
        try {
            const {
                razorpay_order_id,
                razorpay_payment_id,
                razorpay_signature
            } = req.body;

            // Verify signature
            const body = razorpay_order_id + '|' + razorpay_payment_id;
            const expectedSignature = crypto
                .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
                .update(body.toString())
                .digest('hex');

            if (expectedSignature === razorpay_signature) {
                // Save donation to database if user is logged in
                if (req.session.userId) {
                    const user = await User.findById(req.session.userId);
                    user.donations.push({
                        amount: req.body.amount,
                        currency: req.body.currency,
                        razorpayPaymentId: razorpay_payment_id,
                        razorpayOrderId: razorpay_order_id,
                        status: 'success'
                    });
                    await user.save();
                }

                res.json({
                    success: true,
                    message: 'Payment verified successfully'
                });
            } else {
                res.status(400).json({ error: 'Invalid signature' });
            }
        } catch (error) {
            console.error('Payment verification error:', error);
            res.status(500).json({ error: 'Payment verification failed' });
        }
    });
};