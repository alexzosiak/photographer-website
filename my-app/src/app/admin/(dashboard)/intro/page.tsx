import Link from "next/link";

const IntroPage = () => {
    return (
        <div>

            <Link href="/admin">
                        ← Back to dashboard
            </Link>
            <h1>Welcome to the Admin Dashboard</h1>
            <p>
                This is the introduction page for the admin section of the
                application.
            </p>
        </div>
    );
};

export default IntroPage;
