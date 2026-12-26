import type { StartupIssue } from "../compatibility";
import "./StartupError.css";

export function StartupError({ issues }: { issues: StartupIssue[] }) {
	return (
		<main className="startup-error">
			<section role="alert" aria-labelledby="startup-title">
				<div className="startup-brand">
					<img src={import.meta.env.BASE_URL + "batchpix-logo.svg"} alt="" width="32" height="32" />
					Batchpix
				</div>
				<h1 id="startup-title">Can’t start the image engine</h1>
				<p>Resolve the following issues and try again.</p>
				<ul>
					{issues.map(({ title, detail }) => (
						<li key={title}><strong>{title}</strong>{detail}</li>
					))}
				</ul>
				<button className="btn btn-white" onClick={() => location.reload()}>Try again</button>
			</section>
		</main>
	);
}
